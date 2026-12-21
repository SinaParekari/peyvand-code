from django.contrib.auth import get_user_model
from rest_framework.permissions import BasePermission

User = get_user_model()

ADMIN_ROLES = {
    User.Role.SUPER_ADMIN,
    User.Role.MANAGER,
    User.Role.OPERATOR,
}


class IsCommissionAdmin(BasePermission):
    message = "You do not have permission to manage commissions."

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.role in ADMIN_ROLES
        )
