from django.urls import path

from .views import MemberRegistrationView, CurrentUserView

app_name = "member"

urlpatterns = [
    path(
        "members/",
        MemberRegistrationView.as_view(),
        name="member-registration",
    ),
    path("auth/me/", CurrentUserView.as_view(), name="current-user"),

]