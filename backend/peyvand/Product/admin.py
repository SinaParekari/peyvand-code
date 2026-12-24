
from django.contrib import admin
from import_export import resources
from import_export.admin import ImportExportModelAdmin
from unfold.admin import ModelAdmin
from unfold.contrib.filters.admin import RangeDateTimeFilter
from unfold.contrib.import_export.forms import ImportForm, SelectableFieldsExportForm

from .models import Product


class ProductResource(resources.ModelResource):
    class Meta:
        model = Product
        import_id_fields = ("sku",)
        fields = ("sku", "name", "description", "member_price", "retail_price", "bv", "is_active")
        export_order = fields


@admin.register(Product)
class ProductAdmin(ModelAdmin, ImportExportModelAdmin):
    resource_class = ProductResource
    import_form_class = ImportForm
    export_form_class = SelectableFieldsExportForm
    list_filter_submit = True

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
        ("created_at", RangeDateTimeFilter),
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
