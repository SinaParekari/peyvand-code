
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError

from rest_framework import serializers
from phonenumber_field.serializerfields import PhoneNumberField

from .models import MemberProfile

from django.contrib.auth import get_user_model

User = get_user_model()


#region Registration Serializers
class MemberRegistrationSerializer(serializers.Serializer):

    # User fields
    phone_number = PhoneNumberField()
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    email = serializers.EmailField(required=False, allow_blank=True)

    password = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
    )

    confirm_password = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
    )

    # MemberProfile fields
    iban = serializers.CharField(
        max_length=26,
        required=False,
        allow_blank=True,
        allow_null=True,
    )

    referral_code = serializers.CharField(
        max_length=20,
        required=False,
        allow_blank=True,
        write_only=True,
    )

    def validate_phone_number(self, value):
        if MemberProfile.user.field.related_model.objects.filter(
            phone_number=value
        ).exists():
            raise serializers.ValidationError(
                "This phone number is already registered."
            )

        return value

    def validate_password(self, value):
        try:
            validate_password(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages)

        return value

    def validate(self, attrs):

        # Check password confirmation
        if attrs["password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({
                "confirm_password": "Passwords do not match."
            })

        # Resolve referral code to sponsor
        referral_code = attrs.get("referral_code")

        if referral_code:
            try:
                sponsor = MemberProfile.objects.get(
                    referral_code=referral_code
                )
            except MemberProfile.DoesNotExist:
                raise serializers.ValidationError({
                    "referral_code": "Invalid referral code."
                })

            attrs["sponsor"] = sponsor

        return attrs

class MemberRegistrationResponseSerializer(serializers.ModelSerializer):

    phone_number = serializers.CharField(
        source="user.phone_number",
        read_only=True,
    )

    first_name = serializers.CharField(
        source="user.first_name",
        read_only=True,
    )

    last_name = serializers.CharField(
        source="user.last_name",
        read_only=True,
    )

    class Meta:
        model = MemberProfile
        fields = [
            "id",
            "phone_number",
            "first_name",
            "last_name",
            "referral_code",
            "approval_status",
            "membership_status",
            "created_at",
        ]
        read_only_fields = fields
#endregion

class CurrentMemberProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = MemberProfile
        fields = [
            "id",
            "referral_code",
            "approval_status",
            "membership_status",
            "tree_depth",
            "created_at",
        ]
        read_only_fields = fields


class CurrentUserSerializer(serializers.ModelSerializer):
    member_profile = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "phone_number",
            "first_name",
            "last_name",
            "email",
            "address",
            "city",
            "role",
            "member_profile",
        ]
        read_only_fields = fields

    def get_member_profile(self, obj):
        try:
            profile = obj.member_profile
        except MemberProfile.DoesNotExist:
            return None

        return CurrentMemberProfileSerializer(profile).data

class CurrentUserUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = [
            "first_name",
            "last_name",
            "email",
            "address",
            "city",
        ]

class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(
        write_only=True,
        required=True,
        trim_whitespace=False,
    )

    new_password = serializers.CharField(
        write_only=True,
        required=True,
        trim_whitespace=False,
    )

    confirm_password = serializers.CharField(
        write_only=True,
        required=True,
        trim_whitespace=False,
    )

    def validate_old_password(self, value):
        user = self.context["request"].user

        if not user.check_password(value):
            raise serializers.ValidationError(
                "Current password is incorrect."
            )

        return value

    def validate_new_password(self, value):
        user = self.context["request"].user

        validate_password(value, user=user)

        return value

    def validate(self, attrs):
        if attrs["new_password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({
                "confirm_password": "Passwords do not match."
            })

        if attrs["old_password"] == attrs["new_password"]:
            raise serializers.ValidationError({
                "new_password": "New password must be different."
            })

        return attrs

    def save(self, **kwargs):
        user = self.context["request"].user

        user.set_password(self.validated_data["new_password"])
        user.save(update_fields=["password"])

        return user
