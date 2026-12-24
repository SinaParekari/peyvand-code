from django.conf import settings
from django.db import models


class Notification(models.Model):
    class Category(models.TextChoices):
        ORDER = "ORDER", "Order"
        WALLET = "WALLET", "Wallet"
        PAYOUT = "PAYOUT", "Payout"
        COMMISSION = "COMMISSION", "Commission"
        RANK = "RANK", "Rank"
        NETWORK = "NETWORK", "Network"
        ACCOUNT = "ACCOUNT", "Account"
        SYSTEM = "SYSTEM", "System"

    class Level(models.TextChoices):
        INFO = "INFO", "Info"
        SUCCESS = "SUCCESS", "Success"
        WARNING = "WARNING", "Warning"
        ERROR = "ERROR", "Error"

    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notifications",
    )

    category = models.CharField(
        max_length=20,
        choices=Category.choices,
        default=Category.SYSTEM,
    )

    level = models.CharField(
        max_length=12,
        choices=Level.choices,
        default=Level.INFO,
    )

    title = models.CharField(max_length=160)
    message = models.TextField()
    action_url = models.CharField(max_length=255, blank=True, default="")
    metadata = models.JSONField(default=dict, blank=True)

    is_read = models.BooleanField(default=False)
    read_at = models.DateTimeField(null=True, blank=True)

    dedupe_key = models.CharField(
        max_length=180,
        null=True,
        blank=True,
        unique=True,
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Notification"
        verbose_name_plural = "Notifications"
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(
                fields=["recipient", "is_read", "-created_at"],
                name="notif_recipient_read_idx",
            ),
            models.Index(
                fields=["recipient", "category", "-created_at"],
                name="notif_recipient_cat_idx",
            ),
        ]

    def __str__(self):
        return f"[{self.category}] {self.title} -> {self.recipient_id}"
