

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework.generics import RetrieveAPIView, RetrieveUpdateAPIView

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.exceptions import ValidationError
from rest_framework_simplejwt.tokens import RefreshToken

from django.contrib.auth import get_user_model

User = get_user_model()

from .serializers import (
    MemberRegistrationSerializer,
    MemberRegistrationResponseSerializer, CurrentUserSerializer, CurrentUserUpdateSerializer, ChangePasswordSerializer,
)

from .services import create_member

# Create your views here.
class MemberRegistrationView(APIView):

    permission_classes = [AllowAny]

    def post(self, request):

        serializer = MemberRegistrationSerializer(
            data=request.data
        )
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data

        user_data = {
            "first_name": data["first_name"],
            "last_name": data["last_name"],
            "phone_number": data["phone_number"],
        }

        try:
            member = create_member(
                user_data=user_data,
                profile_data={},
                password=data["password"],
                sponsor=data.get("sponsor"),
            )

        except DjangoValidationError as exc:
            raise ValidationError(exc.messages)

        # Generate JWT tokens
        refresh = RefreshToken.for_user(member.user)

        response_serializer = MemberRegistrationResponseSerializer(
            member
        )

        return Response(
            {
                "member": response_serializer.data,
                "tokens": {
                    "access": str(refresh.access_token),
                    "refresh": str(refresh),
                },
            },
            status=status.HTTP_201_CREATED,
        )

class CurrentUserView(RetrieveUpdateAPIView):
    permission_classes = [IsAuthenticated]

    def get_object(self):
        return User.objects.select_related(
            "member_profile"
        ).get(pk=self.request.user.pk)

    def get_serializer_class(self):
        if self.request.method in ["PUT", "PATCH"]:
            return CurrentUserUpdateSerializer

        return CurrentUserSerializer

class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(
            data=request.data,
            context={"request": request},
        )

        serializer.is_valid(raise_exception=True)
        serializer.save()

        return Response(
            {"detail": "Password changed successfully."},
            status=status.HTTP_200_OK,
        )
