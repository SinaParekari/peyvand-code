
from decimal import Decimal

from .models import Product


DEMO_PRODUCTS = [
    {
        "name": "شامپو تقویتی",
        "description": "شامپو مناسب استفاده روزانه.",
        "sku": "PEY-SHP-001",
        "member_price": Decimal("180000.00"),
        "retail_price": Decimal("220000.00"),
        "bv": Decimal("18.00"),
    },
    {
        "name": "کرم مرطوب‌کننده",
        "description": "کرم مرطوب‌کننده مناسب پوست.",
        "sku": "PEY-CRM-001",
        "member_price": Decimal("250000.00"),
        "retail_price": Decimal("300000.00"),
        "bv": Decimal("25.00"),
    },
    {
        "name": "خمیر دندان",
        "description": "خمیر دندان با مصرف روزانه.",
        "sku": "PEY-DNT-001",
        "member_price": Decimal("95000.00"),
        "retail_price": Decimal("120000.00"),
        "bv": Decimal("9.50"),
    },
    {
        "name": "مایع ظرفشویی",
        "description": "مایع شوینده ظروف.",
        "sku": "PEY-DWS-001",
        "member_price": Decimal("85000.00"),
        "retail_price": Decimal("105000.00"),
        "bv": Decimal("8.50"),
    },
    {
        "name": "شامپو بدن",
        "description": "شامپو بدن مناسب استفاده روزانه.",
        "sku": "PEY-BDW-001",
        "member_price": Decimal("160000.00"),
        "retail_price": Decimal("195000.00"),
        "bv": Decimal("16.00"),
    },
    {
        "name": "صابون گیاهی",
        "description": "صابون مناسب شست‌وشوی روزانه.",
        "sku": "PEY-SOP-001",
        "member_price": Decimal("65000.00"),
        "retail_price": Decimal("80000.00"),
        "bv": Decimal("6.50"),
    },
    {
        "name": "کرم ضدآفتاب",
        "description": "محصول مراقبت از پوست.",
        "sku": "PEY-SUN-001",
        "member_price": Decimal("320000.00"),
        "retail_price": Decimal("380000.00"),
        "bv": Decimal("32.00"),
    },
    {
        "name": "دستمال کاغذی",
        "description": "دستمال کاغذی مصرف روزانه.",
        "sku": "PEY-TIS-001",
        "member_price": Decimal("75000.00"),
        "retail_price": Decimal("90000.00"),
        "bv": Decimal("7.50"),
    },
    {
        "name": "کرم دست",
        "description": "کرم مراقبت و مرطوب‌کننده دست.",
        "sku": "PEY-HCR-001",
        "member_price": Decimal("140000.00"),
        "retail_price": Decimal("170000.00"),
        "bv": Decimal("14.00"),
    },
    {
        "name": "شوینده چندمنظوره",
        "description": "شوینده مناسب سطوح مختلف.",
        "sku": "PEY-MCL-001",
        "member_price": Decimal("125000.00"),
        "retail_price": Decimal("150000.00"),
        "bv": Decimal("12.50"),
    },
]


def create_demo_products() -> dict:
    existing_skus = set(
        Product.objects.filter(
            sku__in=[item["sku"] for item in DEMO_PRODUCTS]
        ).values_list("sku", flat=True)
    )

    products_to_create = [
        Product(**item)
        for item in DEMO_PRODUCTS
        if item["sku"] not in existing_skus
    ]

    Product.objects.bulk_create(
        products_to_create,
        batch_size=100,
    )

    return {
        "created": len(products_to_create),
        "skipped": len(existing_skus),
    }
