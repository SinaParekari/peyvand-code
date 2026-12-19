
from django.db import models
from django.core.validators import RegexValidator
from phonenumber_field.modelfields import PhoneNumberField


class CustomerContact(models.Model):

    member = models.ForeignKey(
        "Member.MemberProfile",
        on_delete=models.PROTECT,
        related_name="customers",
    )

    full_name = models.CharField(max_length=150)

    phone_number = PhoneNumberField()

    address = models.TextField()

    postal_code = models.CharField(
        max_length=10,
        validators=[
            RegexValidator(
                regex=r"^\d{10}$",
                message="Postal code must contain exactly 10 digits.",
            )
        ],
    )

    city = models.CharField(max_length=100, blank=True, null=True)

    email = models.EmailField(
        blank=True,
    )

    note = models.TextField(
        blank=True,
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Customer Contact"
        verbose_name_plural = "Customer Contacts"
        # ordering = ["-created_at"]

        constraints = [
            models.UniqueConstraint(
                fields=["member", "phone_number"],
                name="unique_customer_phone_per_member",
            ),
        ]

    def __str__(self):
        return f"{self.full_name} - {self.phone_number}"
