import logging

from rest_framework.exceptions import Throttled
from rest_framework.throttling import AnonRateThrottle, ScopedRateThrottle, UserRateThrottle
from rest_framework.views import exception_handler
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

logger = logging.getLogger("peyvand.throttles")


class PostScopedRateThrottle(ScopedRateThrottle):
    """Apply a strict scoped rate limit only to POST requests."""

    def allow_request(self, request, view):
        if request.method != "POST":
            return True
        return super().allow_request(request, view)


class ThrottledTokenObtainPairView(TokenObtainPairView):
    throttle_classes = [AnonRateThrottle, ScopedRateThrottle]
    throttle_scope = "login"


class ThrottledTokenRefreshView(TokenRefreshView):
    throttle_classes = [AnonRateThrottle, ScopedRateThrottle]
    throttle_scope = "token_refresh"


def throttled_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if isinstance(exc, Throttled):
        request = context.get("request")
        user = getattr(request, "user", None)
        user_id = getattr(user, "pk", None) if user and getattr(user, "is_authenticated", False) else None
        logger.warning(
            "api.throttled method=%s path=%s user_id=%s wait=%s",
            getattr(request, "method", "-"),
            getattr(request, "path", "-"),
            user_id,
            round(exc.wait, 1) if exc.wait is not None else "-",
        )
    return response
