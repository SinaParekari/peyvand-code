
from django.contrib import admin

from .models import Product


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):

    # List page
    list_display = (
        "name",
        "sku",
        "member_price",
        "retail_price",
        "bv",
        "is_active",
        "created_at",
    )

    list_filter = (
        "is_active",
        "created_at",
    )

    search_fields = (
        "name",
        "sku",
    )

    ordering = ("name",)

    list_per_page = 25

    list_editable = (
        "is_active",
    )

    # Detail page
    fieldsets = (
        ("Product Information", {
            "fields": (
                "name",
                "sku",
                "description",
                "is_active",
            )
        }),

        ("Pricing & Business Volume", {
            "fields": (
                "member_price",
                "retail_price",
                "bv",
            )
        }),

        ("Timestamps", {
            "fields": (
                "created_at",
                "updated_at",
            )
        }),
    )

    readonly_fields = (
        "created_at",
        "updated_at",
    )

    def has_delete_permission(self, request, obj=None):
        return False
