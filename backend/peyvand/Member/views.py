

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Count
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.generics import GenericAPIView, RetrieveAPIView, RetrieveUpdateAPIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.throttling import AnonRateThrottle, ScopedRateThrottle, UserRateThrottle
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from CustomerContact.permissions import IsApprovedActiveMember
from .models import MemberProfile
from .serializers import (
    ChangePasswordSerializer,
    CurrentUserSerializer,
    CurrentUserUpdateSerializer,
    MemberRegistrationResponseSerializer,
    MemberRegistrationSerializer,
    NetworkDownlineEntrySerializer,
    NetworkMemberSerializer,
    NetworkSummarySerializer,
    NetworkTreeResponseSerializer,
    NetworkUplineEntrySerializer,
    build_network_member_payload,
)
from .services import (
    MAX_TREE_DEPTH,
    create_member,
    get_direct_members,
    get_downline_members,
    get_network_depth,
    get_upline_at_level,
    get_upline_chain,
)

User = get_user_model()

# Create your views here.
class MemberRegistrationView(APIView):

    permission_classes = [AllowAny]
    throttle_classes = [AnonRateThrottle, ScopedRateThrottle]
    throttle_scope = "register"

    def post(self, request):

        serializer = MemberRegistrationSerializer(
            data=request.data
        )
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data

        user_data = {
            "first_name": data["first_name"],
            "last_name": data["last_name"],
            "phone_number": data["phone_number"],
        }

        try:
            member = create_member(
                user_data=user_data,
                profile_data={},
                password=data["password"],
                sponsor=data.get("sponsor"),
            )

        except DjangoValidationError as exc:
            raise ValidationError(exc.messages)

        # Generate JWT tokens
        refresh = RefreshToken.for_user(member.user)

        response_serializer = MemberRegistrationResponseSerializer(
            member
        )

        return Response(
            {
                "member": response_serializer.data,
                "tokens": {
                    "access": str(refresh.access_token),
                    "refresh": str(refresh),
                },
            },
            status=status.HTTP_201_CREATED,
        )

class CurrentUserView(RetrieveUpdateAPIView):
    permission_classes = [IsAuthenticated]

    def get_object(self):
        return User.objects.select_related(
            "member_profile"
        ).get(pk=self.request.user.pk)

    def get_serializer_class(self):
        if self.request.method in ["PUT", "PATCH"]:
            return CurrentUserUpdateSerializer

        return CurrentUserSerializer

class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [UserRateThrottle, ScopedRateThrottle]
    throttle_scope = "change_password"

    def post(self, request):
        serializer = ChangePasswordSerializer(
            data=request.data,
            context={"request": request},
        )

        serializer.is_valid(raise_exception=True)
        serializer.save()

        return Response(
            {"detail": "Password changed successfully."},
            status=status.HTTP_200_OK,
        )


#region Network API Helpers & Views
def _parse_bool_param(value: str | None, default: bool, name: str) -> bool:
    if value is None or value == "":
        return default
    lowered = value.strip().lower()
    if lowered in {"true", "1", "yes"}:
        return True
    if lowered in {"false", "0", "no"}:
        return False
    raise ValidationError({name: f"Invalid boolean value for '{name}'."})


def _parse_int_param(
    value: str | None,
    *,
    default: int | None,
    name: str,
    min_value: int = 0,
    max_value: int | None = None,
) -> int | None:
    if value is None or value == "":
        return default
    try:
        parsed = int(value)
    except (TypeError, ValueError):
        raise ValidationError({name: f"'{name}' must be an integer."})
    if parsed < min_value:
        raise ValidationError({name: f"'{name}' must be at least {min_value}."})
    if max_value is not None and parsed > max_value:
        raise ValidationError({name: f"'{name}' cannot exceed {max_value}."})
    return parsed


def _get_sponsor_name(member: MemberProfile) -> str | None:
    if member.sponsor_id is None:
        return None
    sponsor = (
        MemberProfile.objects
        .select_related("user")
        .only("id", "user__first_name", "user__last_name")
        .filter(pk=member.sponsor_id)
        .first()
    )
    if sponsor is None:
        return None
    return f"{sponsor.user.first_name or ''} {sponsor.user.last_name or ''}".strip() or None


def _build_network_summary(
    member: MemberProfile,
    *,
    downline_entries: list[dict],
    max_depth: int,
) -> dict:
    direct_qs = get_direct_members(member, active_only=False)
    direct_count = direct_qs.count()
    active_direct_count = get_direct_members(member, active_only=True).count()

    total_members = len(downline_entries)
    active_members = 0
    by_level: dict[str, dict[str, int]] = {}

    for entry in downline_entries:
        lvl_key = str(entry["level"])
        node = entry["member"]
        is_active = (
            node.approval_status == MemberProfile.ApprovalStatus.APPROVED
            and node.membership_status == MemberProfile.MembershipStatus.ACTIVE
            and bool(node.user.is_active)
        )
        if is_active:
            active_members += 1
        bucket = by_level.setdefault(lvl_key, {"total": 0, "active": 0})
        bucket["total"] += 1
        if is_active:
            bucket["active"] += 1

    sponsor_payload = None
    uplines = get_upline_chain(member, max_depth=1, include_inactive=True)
    if uplines:
        sponsor_member = uplines[0]["member"]
        sponsor_direct_count = sponsor_member.direct_referrals.count()
        sponsor_payload = build_network_member_payload(
            sponsor_member,
            level=-1,
            direct_count=sponsor_direct_count,
            sponsor_name=None,
        )

    return {
        "referral_code": member.referral_code,
        "tree_depth": member.tree_depth,
        "sponsor": sponsor_payload,
        "direct_count": direct_count,
        "active_direct_count": active_direct_count,
        "total_members": total_members,
        "active_members": active_members,
        "network_depth": get_network_depth(member, max_depth=max_depth),
        "by_level": by_level,
    }


def _raise_drf_validation(exc: DjangoValidationError):
    detail = exc.message_dict if hasattr(exc, "message_dict") else exc.messages
    raise ValidationError(detail)


class NetworkSummaryView(GenericAPIView):
    serializer_class = NetworkSummarySerializer
    permission_classes = [IsApprovedActiveMember]

    @extend_schema(
        summary="Get privacy-safe network summary KPIs for the current member",
        parameters=[
            OpenApiParameter(
                name="max_depth",
                type=int,
                location=OpenApiParameter.QUERY,
                description="Maximum downline depth (0..10).",
            ),
        ],
        responses={200: NetworkSummarySerializer},
    )
    def get(self, request):
        max_depth = _parse_int_param(
            request.query_params.get("max_depth"),
            default=MAX_TREE_DEPTH,
            name="max_depth",
            min_value=0,
            max_value=MAX_TREE_DEPTH,
        )
        member = request.user.member_profile

        try:
            downline = get_downline_members(
                member=member,
                max_depth=max_depth,
                active_only=False,
            )
            summary = _build_network_summary(
                member,
                downline_entries=downline,
                max_depth=max_depth,
            )
        except DjangoValidationError as exc:
            _raise_drf_validation(exc)

        return Response(
            NetworkSummarySerializer(summary).data,
            status=status.HTTP_200_OK,
        )


class NetworkTreeView(GenericAPIView):
    serializer_class = NetworkTreeResponseSerializer
    permission_classes = [IsApprovedActiveMember]

    @extend_schema(
        summary="Get nested downline network tree and summary KPIs for the current member",
        parameters=[
            OpenApiParameter(
                name="max_depth",
                type=int,
                location=OpenApiParameter.QUERY,
                description="Maximum tree depth (0..10).",
            ),
        ],
        responses={200: NetworkTreeResponseSerializer},
    )
    def get(self, request):
        max_depth = _parse_int_param(
            request.query_params.get("max_depth"),
            default=MAX_TREE_DEPTH,
            name="max_depth",
            min_value=0,
            max_value=MAX_TREE_DEPTH,
        )
        member = (
            MemberProfile.objects
            .select_related("user", "current_rank", "sponsor", "sponsor__user")
            .get(pk=request.user.member_profile.pk)
        )

        try:
            downline = get_downline_members(
                member=member,
                max_depth=max_depth,
                active_only=False,
            )
            summary = _build_network_summary(
                member,
                downline_entries=downline,
                max_depth=max_depth,
            )
        except DjangoValidationError as exc:
            _raise_drf_validation(exc)

        # Compute real direct_count for every member in the returned subtree in 1 query.
        node_ids = [member.pk] + [entry["member"].pk for entry in downline]
        direct_counts = dict(
            MemberProfile.objects
            .filter(sponsor_id__in=node_ids)
            .values("sponsor_id")
            .annotate(total=Count("id"))
            .values_list("sponsor_id", "total")
        )

        root_payload = build_network_member_payload(
            member,
            level=0,
            direct_count=direct_counts.get(member.pk, 0),
            sponsor_name=_get_sponsor_name(member),
        )
        root_payload["children"] = []
        nodes_by_id = {member.pk: root_payload}

        # downline is ordered by tree_depth ascending, so parents always precede children.
        for entry in downline:
            child_member = entry["member"]
            parent_node = nodes_by_id.get(child_member.sponsor_id)
            child_payload = build_network_member_payload(
                child_member,
                level=entry["level"],
                direct_count=direct_counts.get(child_member.pk, 0),
                sponsor_name=parent_node["full_name"] if parent_node else None,
            )
            child_payload["children"] = []
            nodes_by_id[child_member.pk] = child_payload

            if parent_node is not None:
                parent_node["children"].append(child_payload)

        return Response(
            {
                "summary": NetworkSummarySerializer(summary).data,
                "tree": root_payload,
            },
            status=status.HTTP_200_OK,
        )


class NetworkDirectMembersView(GenericAPIView):
    serializer_class = NetworkMemberSerializer
    permission_classes = [IsApprovedActiveMember]

    @extend_schema(
        summary="List direct frontline referrals (level 1) of the current member",
        parameters=[
            OpenApiParameter(
                name="active_only",
                type=bool,
                location=OpenApiParameter.QUERY,
                description="Return only active approved direct members.",
            ),
        ],
        responses={200: NetworkMemberSerializer(many=True)},
    )
    def get(self, request):
        active_only = _parse_bool_param(
            request.query_params.get("active_only"),
            default=False,
            name="active_only",
        )
        member = request.user.member_profile

        try:
            direct_qs = get_direct_members(member=member, active_only=active_only)
            direct_list = list(direct_qs.annotate(direct_total=Count("direct_referrals")))
        except DjangoValidationError as exc:
            _raise_drf_validation(exc)

        sponsor_name = (
            f"{request.user.first_name or ''} {request.user.last_name or ''}".strip() or None
        )
        payload = [
            build_network_member_payload(
                direct,
                level=1,
                direct_count=direct.direct_total,
                sponsor_name=sponsor_name,
            )
            for direct in direct_list
        ]

        return Response(
            NetworkMemberSerializer(payload, many=True).data,
            status=status.HTTP_200_OK,
        )


class NetworkDownlineView(GenericAPIView):
    serializer_class = NetworkDownlineEntrySerializer
    permission_classes = [IsApprovedActiveMember]

    @extend_schema(
        summary="List downline members with true relative levels",
        parameters=[
            OpenApiParameter(name="max_depth", type=int, location=OpenApiParameter.QUERY),
            OpenApiParameter(name="active_only", type=bool, location=OpenApiParameter.QUERY),
            OpenApiParameter(
                name="level",
                type=int,
                location=OpenApiParameter.QUERY,
                description="Optional exact relative level filter.",
            ),
        ],
        responses={200: NetworkDownlineEntrySerializer(many=True)},
    )
    def get(self, request):
        max_depth = _parse_int_param(
            request.query_params.get("max_depth"),
            default=MAX_TREE_DEPTH,
            name="max_depth",
            min_value=0,
            max_value=MAX_TREE_DEPTH,
        )
        active_only = _parse_bool_param(
            request.query_params.get("active_only"),
            default=False,
            name="active_only",
        )
        exact_level = _parse_int_param(
            request.query_params.get("level"),
            default=None,
            name="level",
            min_value=1,
            max_value=MAX_TREE_DEPTH,
        )
        member = request.user.member_profile

        try:
            effective_max_depth = exact_level if exact_level is not None else max_depth
            downline = get_downline_members(
                member=member,
                max_depth=effective_max_depth,
                active_only=active_only,
            )
        except DjangoValidationError as exc:
            _raise_drf_validation(exc)

        if exact_level is not None:
            downline = [entry for entry in downline if entry["level"] == exact_level]

        member_ids = [entry["member"].pk for entry in downline]
        direct_counts = (
            dict(
                MemberProfile.objects
                .filter(sponsor_id__in=member_ids)
                .values("sponsor_id")
                .annotate(total=Count("id"))
                .values_list("sponsor_id", "total")
            )
            if member_ids
            else {}
        )

        payload = [
            {
                "level": entry["level"],
                "member": build_network_member_payload(
                    entry["member"],
                    level=entry["level"],
                    direct_count=direct_counts.get(entry["member"].pk, 0),
                ),
            }
            for entry in downline
        ]

        return Response(
            NetworkDownlineEntrySerializer(payload, many=True).data,
            status=status.HTTP_200_OK,
        )


class NetworkUplinesView(GenericAPIView):
    serializer_class = NetworkUplineEntrySerializer
    permission_classes = [IsApprovedActiveMember]

    @extend_schema(
        summary="List upline chain (or exact level) preserving true levels",
        parameters=[
            OpenApiParameter(name="max_depth", type=int, location=OpenApiParameter.QUERY),
            OpenApiParameter(name="include_inactive", type=bool, location=OpenApiParameter.QUERY),
            OpenApiParameter(
                name="level",
                type=int,
                location=OpenApiParameter.QUERY,
                description="Optional exact upline level (1 = direct sponsor).",
            ),
        ],
        responses={200: NetworkUplineEntrySerializer(many=True)},
    )
    def get(self, request):
        max_depth = _parse_int_param(
            request.query_params.get("max_depth"),
            default=MAX_TREE_DEPTH,
            name="max_depth",
            min_value=0,
            max_value=MAX_TREE_DEPTH,
        )
        include_inactive = _parse_bool_param(
            request.query_params.get("include_inactive"),
            default=True,
            name="include_inactive",
        )
        exact_level = _parse_int_param(
            request.query_params.get("level"),
            default=None,
            name="level",
            min_value=1,
            max_value=MAX_TREE_DEPTH,
        )
        member = request.user.member_profile

        try:
            if exact_level is not None:
                upline = get_upline_at_level(
                    member=member,
                    level=exact_level,
                    include_inactive=include_inactive,
                )
                chain = (
                    [
                        {
                            "level": exact_level,
                            "member": upline,
                            "is_active": (
                                upline.approval_status == MemberProfile.ApprovalStatus.APPROVED
                                and upline.membership_status == MemberProfile.MembershipStatus.ACTIVE
                                and bool(upline.user.is_active)
                            ),
                        }
                    ]
                    if upline is not None
                    else []
                )
            else:
                chain = get_upline_chain(
                    member=member,
                    max_depth=max_depth,
                    include_inactive=include_inactive,
                )
        except DjangoValidationError as exc:
            _raise_drf_validation(exc)

        member_ids = [entry["member"].pk for entry in chain]
        direct_counts = (
            dict(
                MemberProfile.objects
                .filter(sponsor_id__in=member_ids)
                .values("sponsor_id")
                .annotate(total=Count("id"))
                .values_list("sponsor_id", "total")
            )
            if member_ids
            else {}
        )

        payload = [
            {
                "level": entry["level"],
                "is_active": entry["is_active"],
                "member": build_network_member_payload(
                    entry["member"],
                    level=entry["level"],
                    direct_count=direct_counts.get(entry["member"].pk, 0),
                ),
            }
            for entry in chain
        ]

        return Response(
            NetworkUplineEntrySerializer(payload, many=True).data,
            status=status.HTTP_200_OK,
        )
#endregion
