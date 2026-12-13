from django.urls import path

from .views import MemberRegistrationView

app_name = "member"

urlpatterns = [
    path(
        "members/",
        MemberRegistrationView.as_view(),
        name="member-registration",
    ),
]