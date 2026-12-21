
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
            "iban",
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

import re


IRAN_IBAN_REGEX = re.compile(r"^IR[0-9]{24}$")


class CurrentUserUpdateSerializer(serializers.ModelSerializer):
    iban = serializers.CharField(
        max_length=40,
        required=False,
        allow_blank=True,
        allow_null=True,
        write_only=True,
    )

    class Meta:
        model = User
        fields = [
            "first_name",
            "last_name",
            "email",
            "address",
            "city",
            "iban",
        ]

    def validate_iban(self, value):
        if value is None:
            return None
        cleaned = "".join(str(value).split()).upper()
        if not cleaned:
            return None
        if not IRAN_IBAN_REGEX.match(cleaned):
            raise serializers.ValidationError(
                "Enter a valid Iranian IBAN (IR followed by 24 digits)."
            )
        return cleaned

    def update(self, instance, validated_data):
        has_iban = "iban" in validated_data
        iban_value = validated_data.pop("iban", None)

        instance = super().update(instance, validated_data)

        if has_iban:
            try:
                profile = instance.member_profile
            except MemberProfile.DoesNotExist:
                profile = None

            if profile is not None:
                profile.iban = iban_value
                profile.save(update_fields=["iban", "updated_at"])

        return instance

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


#region Network Serializers (privacy-safe organizational data only)
def build_network_member_payload(
    member: MemberProfile,
    *,
    level: int = 0,
    direct_count: int = 0,
    sponsor_name: str | None = None,
) -> dict:
    full_name = f"{member.user.first_name or ''} {member.user.last_name or ''}".strip()
    is_active = (
        member.approval_status == MemberProfile.ApprovalStatus.APPROVED
        and member.membership_status == MemberProfile.MembershipStatus.ACTIVE
        and bool(member.user.is_active)
    )
    if sponsor_name is None and member.sponsor_id is not None and "sponsor" in member._state.fields_cache:
        sponsor = member.sponsor
        if sponsor is not None and "user" in sponsor._state.fields_cache:
            sponsor_name = f"{sponsor.user.first_name or ''} {sponsor.user.last_name or ''}".strip() or None

    return {
        "id": member.pk,
        "referral_code": member.referral_code,
        "full_name": full_name,
        "rank": member.current_rank.name if member.current_rank_id and member.current_rank else None,
        "approval_status": member.approval_status,
        "membership_status": member.membership_status,
        "is_active": is_active,
        "level": level,
        "tree_depth": member.tree_depth,
        "sponsor_id": member.sponsor_id,
        "sponsor_name": sponsor_name,
        "joined_at": member.created_at,
        "direct_count": direct_count,
    }


class NetworkMemberSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    referral_code = serializers.CharField()
    full_name = serializers.CharField(allow_blank=True)
    rank = serializers.CharField(allow_null=True)
    approval_status = serializers.CharField()
    membership_status = serializers.CharField()
    is_active = serializers.BooleanField()
    level = serializers.IntegerField()
    tree_depth = serializers.IntegerField()
    sponsor_id = serializers.IntegerField(allow_null=True)
    sponsor_name = serializers.CharField(allow_null=True)
    joined_at = serializers.DateTimeField()
    direct_count = serializers.IntegerField()


class NetworkTreeNodeSerializer(NetworkMemberSerializer):
    children = serializers.ListField(child=serializers.DictField())


class NetworkLevelCountSerializer(serializers.Serializer):
    total = serializers.IntegerField()
    active = serializers.IntegerField()


class NetworkSummarySerializer(serializers.Serializer):
    referral_code = serializers.CharField()
    tree_depth = serializers.IntegerField()
    sponsor = NetworkMemberSerializer(allow_null=True)
    direct_count = serializers.IntegerField()
    active_direct_count = serializers.IntegerField()
    total_members = serializers.IntegerField()
    active_members = serializers.IntegerField()
    network_depth = serializers.IntegerField()
    by_level = serializers.DictField(child=NetworkLevelCountSerializer())


class NetworkTreeResponseSerializer(serializers.Serializer):
    summary = NetworkSummarySerializer()
    tree = NetworkTreeNodeSerializer()


class NetworkDownlineEntrySerializer(serializers.Serializer):
    level = serializers.IntegerField()
    member = NetworkMemberSerializer()


class NetworkUplineEntrySerializer(serializers.Serializer):
    level = serializers.IntegerField()
    is_active = serializers.BooleanField()
    member = NetworkMemberSerializer()
#endregion
