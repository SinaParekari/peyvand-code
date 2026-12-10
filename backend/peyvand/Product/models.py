
from decimal import Decimal

from django.db import models
from django.core.validators import MinValueValidator
from django.db.models import Q

#TODO: Prices and BV most be SnapShot in OrderItem
class Product(models.Model):

    name = models.CharField(
        max_length=200,
    )

    description = models.TextField(
        blank=True,
    )

    sku = models.CharField(
        max_length=50,
        unique=True,
    )

    member_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0"))],
    )

    retail_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0"))],
    )

    bv = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0"))],
    )

    is_active = models.BooleanField(
        default=True,
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Product"
        verbose_name_plural = "Products"
        # ordering = ["-created_at"]

        constraints = [
            models.CheckConstraint(
                condition=Q(member_price__gte=0),
                name="product_member_price_gte_0",
            ),
            models.CheckConstraint(
                condition=Q(retail_price__gte=0),
                name="product_retail_price_gte_0",
            ),
            models.CheckConstraint(
                condition=Q(bv__gte=0),
                name="product_bv_gte_0",
            ),
            models.CheckConstraint(
                condition=Q(retail_price__gte=models.F("member_price")),
                name="product_retail_gte_member_price",
            ),
        ]

    def __str__(self):
        return f"{self.name} ({self.sku})"
