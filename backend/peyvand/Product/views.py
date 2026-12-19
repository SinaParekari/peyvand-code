from rest_framework.generics import ListAPIView

from .models import Product
from .serializers import ProductListSerializer
from CustomerContact.permissions import IsApprovedActiveMember


class ProductListAPIView(ListAPIView):

    serializer_class = ProductListSerializer
    permission_classes = [IsApprovedActiveMember]

    queryset = Product.objects.filter(is_active=True)