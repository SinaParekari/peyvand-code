from django.contrib import admin
from django.contrib.auth.admin import GroupAdmin as BaseGroupAdmin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.contrib.auth.models import Group
from unfold.admin import ModelAdmin
from unfold.forms import AdminPasswordChangeForm, UserChangeForm, UserCreationForm

from .models import User

admin.site.unregister(Group)


@admin.register(Group)
class GroupAdmin(BaseGroupAdmin, ModelAdmin):
    pass


@admin.register(User)
class UserAdmin(BaseUserAdmin, ModelAdmin):
    form = UserChangeForm
    add_form = UserCreationForm
    change_password_form = AdminPasswordChangeForm

    # List page
    list_display = (
        "phone_number",
        "username",
        "role",
        "is_active",
        "is_staff",
        "date_joined",
    )

    list_filter = (
        "role",
        "is_active",
        "is_staff",
        "date_joined",
    )

    search_fields = (
        "phone_number",
        "username",
        "first_name",
        "last_name",
        "email",
    )

    ordering = ("-date_joined",)

    list_per_page = 25

    # Detail / Edit page
    fieldsets = (
        ("Account Information", {
            "fields": (
                "phone_number",
                "password",
            )
        }),

        ("Personal Information", {
            "fields": (
                "first_name",
                "last_name",
                "email",
            )
        }),

        ("Role & Permissions", {
            "fields": (
                "role",
                "is_active",
                "is_staff",
                "is_superuser",
                "groups",
                "user_permissions",
            )
        }),

        ("Important Dates", {
            "fields": (
                "last_login",
                "date_joined",
            )
        }),
    )

    readonly_fields = (
        "last_login",
        "date_joined",
    )

    # Add user page
    add_fieldsets = (
        ("Account Information", {
            "classes": ("wide",),
            "fields": (
                "phone_number",
                "password1",
                "password2",
                "role",
                "is_active",
                "is_staff",
            ),
        }),
    )
