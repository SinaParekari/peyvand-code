"""
URL configuration for peyvand project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.1/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.urls import path, include
from .admin_tools import admin_tools_view
from .throttles import ThrottledTokenObtainPairView, ThrottledTokenRefreshView
from .views import home

from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularSwaggerView,
    SpectacularRedocView,
)


urlpatterns = [
    path("i18n/", include("django.conf.urls.i18n")),
    path("admin/tools/", admin_tools_view, name="admin-tools"),
    path('admin/', admin.site.urls),
    path(
        "api/auth/token/",
        ThrottledTokenObtainPairView.as_view(),
        name="token_obtain_pair",
    ),
    path(
        "api/auth/token/refresh/",
        ThrottledTokenRefreshView.as_view(),
        name="token_refresh",
    ),
    path("", home, name="home"),

    path("api/", include("Member.urls")),

    path(
        "api/customers/",
        include("CustomerContact.urls"),
    ),

    path("api/products/", include("Product.urls")),

    path("api/orders/", include("Order.urls")),

    path("api/wallet/", include("Wallet.urls")),

    path("api/payment/", include("Payment.urls")),

    path("api/commissions/", include("Commission.urls")),

    path("api/notifications/", include("Notification.urls")),

    path(
        "api/schema/",
        SpectacularAPIView.as_view(),
        name="schema",
    ),

    path(
        "api/docs/",
        SpectacularSwaggerView.as_view(url_name="schema"),
        name="swagger-ui",
    ),

    path(
        "api/redoc/",
        SpectacularRedocView.as_view(url_name="schema"),
        name="redoc",
    ),
]