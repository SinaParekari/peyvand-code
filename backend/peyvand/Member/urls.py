from django.urls import path

from .views import MemberRegistrationView, CurrentUserView, ChangePasswordView

app_name = "member"

urlpatterns = [
    path(
        "members/",
        MemberRegistrationView.as_view(),
        name="member-registration",
    ),
    path("auth/me/", CurrentUserView.as_view(), name="current-user"),

    path(
        "auth/change-password/",
        ChangePasswordView.as_view(),
        name="change-password",
    ),

]