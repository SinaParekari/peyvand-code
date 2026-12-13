
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError

from rest_framework import serializers
from phonenumber_field.serializerfields import PhoneNumberField

from .models import MemberProfile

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


