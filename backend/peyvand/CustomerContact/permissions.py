from rest_framework.permissions import BasePermission
from Member.models import MemberProfile


class IsApprovedActiveMember(BasePermission):

    message = "Your membership is not active or approved."

    def has_permission(self, request, view):

        user = request.user

        if not user or not user.is_authenticated:
            return False

        try:
            profile = user.member_profile
        except MemberProfile.DoesNotExist:
            return False

        return (
            profile.approval_status == MemberProfile.ApprovalStatus.APPROVED
            and
            profile.membership_status == MemberProfile.MembershipStatus.ACTIVE
        )