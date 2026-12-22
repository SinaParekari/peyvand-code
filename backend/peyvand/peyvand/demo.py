"""
Master demo data runner for the PEYVAND project.

Runs every app's `demo.py` seeder in strict dependency order so a fresh
development database can be populated with a single command.

Order:
    1. user             -> staff users (SUPER_ADMIN, MANAGER, OPERATOR) + base users
    2. MLMConfig        -> active MLMSystemConfig + 5 RankTierConfig tiers (Bronze..Diamond)
    3. Member           -> 30 approved active members + referral tree + wallets
    4. Product          -> 10 demo products
    5. CustomerContact  -> 3 customers per member
    6. Wallet           -> wallet top-ups & ledger history
    7. Order            -> orders across statuses & payment methods
    8. History          -> backfilled order status transition history
    9. Payment          -> payment attempts & payout requests
   10. Commission       -> monthly cycles, frozen rank_tiers snapshots, commission entries

Usage in Django shell:
    from peyvand.demo import seed_all_demo_data
    seed_all_demo_data()
"""

from Commission.demo import create_demo_commissions
from CustomerContact.demo import create_demo_customer_contacts
from History.demo import create_demo_order_status_history
from Member.demo import DEMO_MEMBER_COUNT, seed_demo_members
from MLMConfig.demo import create_demo_mlm_config
from Order.demo import create_demo_orders
from Payment.demo import create_demo_payments_and_payouts
from Product.demo import create_demo_products
from user.demo import create_demo_users
from Wallet.demo import create_demo_wallets_and_topups


def seed_all_demo_data(
    *,
    member_count: int = DEMO_MEMBER_COUNT,
    order_member_limit: int = 12,
    payout_member_limit: int = 8,
    credit_commission_wallets: bool = True,
    verbose: bool = True,
) -> dict:
    """
    Execute all app demo seeders in dependency order and return a summary dict.
    Safe to run multiple times (each underlying seeder is idempotent).
    """
    results: dict = {}

    steps = [
        ("user", lambda: create_demo_users()),
        ("MLMConfig", lambda: create_demo_mlm_config()),
        ("Member", lambda: seed_demo_members(count=member_count)),
        ("Product", lambda: create_demo_products()),
        ("CustomerContact", lambda: create_demo_customer_contacts()),
        ("Wallet", lambda: create_demo_wallets_and_topups()),
        ("Order", lambda: create_demo_orders(member_limit=order_member_limit)),
        ("History", lambda: create_demo_order_status_history()),
        (
            "Payment",
            lambda: create_demo_payments_and_payouts(
                payout_member_limit=payout_member_limit,
            ),
        ),
        (
            "Commission",
            lambda: create_demo_commissions(
                credit_wallets=credit_commission_wallets,
            ),
        ),
    ]

    for app_name, runner in steps:
        if verbose:
            print(f"[demo] Seeding {app_name}...")
        output = runner()
        results[app_name] = output
        if verbose:
            summary = f"{len(output)} member(s)" if app_name == "Member" else output
            print(f"[demo] Done {app_name}: {summary}")

    if verbose:
        print("[demo] All demo seeders completed successfully.")

    return results
