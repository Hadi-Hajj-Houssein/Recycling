"""Everything for launch: pickups, points, notifications, account safety.

Only adds columns and tables. No column, table or row is removed.

Revision ID: c1a7e0b2d9f4
Revises: 8f7fc3e76a26
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "c1a7e0b2d9f4"
down_revision: Union[str, Sequence[str], None] = "8f7fc3e76a26"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

TZ = sa.DateTime(timezone=True)
NEW_TABLES = ("page_views", "error_events", "contact_messages", "notifications", "login_attempts", "email_tokens",
              "admins", "point_entries", "item_photos", "pickup_events")


def _flag(name, default):
    return sa.Column(name, sa.Boolean(), nullable=False, server_default=sa.true() if default else sa.false())


def _add(table, *columns):
    """Skips a column that is already there, in case the live database was changed by hand."""
    have = {c["name"] for c in sa.inspect(op.get_bind()).get_columns(table)}
    for column in columns:
        if column.name not in have:
            op.add_column(table, column)


def _created(nullable=True):
    return sa.Column("created_at", TZ, server_default=sa.func.now(), nullable=nullable)


def upgrade() -> None:
    _add("users", sa.Column("area", sa.String(120)), _flag("email_verified", False), _flag("is_active", True),
         _flag("on_leaderboard", True), _flag("email_updates", True),
         sa.Column("token_version", sa.Integer(), nullable=False, server_default="0"), sa.Column("created_at", TZ))
    _add("companies", sa.Column("phone_number", sa.String(20)), sa.Column("address", sa.String(255)),
         sa.Column("description", sa.Text()),
         sa.Column("areas", sa.JSON(), nullable=False, server_default="[]"),
         sa.Column("materials", sa.JSON(), nullable=False, server_default="[]"),
         sa.Column("opening_hours", sa.JSON(), nullable=False, server_default="{}"),
         sa.Column("approval", sa.String(20), nullable=False, server_default="pending"),
         _flag("email_verified", False), _flag("is_active", True), _flag("email_updates", True),
         sa.Column("token_version", sa.Integer(), nullable=False, server_default="0"), sa.Column("created_at", TZ))
    for table in ("users", "companies"):  # the join date of older accounts isn't known, so it stays empty
        op.alter_column(table, "created_at", server_default=sa.func.now())
        # Accounts from before email checks existed keep working.
        op.execute(f"UPDATE {table} SET email_verified = true")
    op.execute("UPDATE companies SET approval = 'approved'")

    op.create_table(
        "pickups", sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("company_id", sa.Integer(), sa.ForeignKey("companies.id"), nullable=False),
        sa.Column("status", sa.String(20), nullable=False), sa.Column("preferred_at", TZ),
        sa.Column("scheduled_at", TZ), sa.Column("collected_at", TZ),
        sa.Column("address", sa.String(255), nullable=False), sa.Column("area", sa.String(120), nullable=False),
        sa.Column("phone", sa.String(20)), sa.Column("notes", sa.Text()), sa.Column("reason", sa.Text()),
        sa.Column("released_items", sa.JSON()), _created())
    for column in ("user_id", "company_id", "status"):
        op.create_index(f"ix_pickups_{column}", "pickups", [column])
    op.create_table(
        "pickup_events", sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("pickup_id", sa.Integer(), sa.ForeignKey("pickups.id", ondelete="CASCADE"), nullable=False),
        sa.Column("status", sa.String(20), nullable=False), sa.Column("actor", sa.String(10), nullable=False),
        sa.Column("note", sa.Text()), _created())
    op.create_index("ix_pickup_events_pickup_id", "pickup_events", ["pickup_id"])
    op.create_table(
        "point_entries", sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("pickup_id", sa.Integer(), sa.ForeignKey("pickups.id"), nullable=False, unique=True),
        sa.Column("points", sa.Integer(), nullable=False), sa.Column("weight", sa.Float(), nullable=False), _created())
    op.create_index("ix_point_entries_user_id", "point_entries", ["user_id"])

    _add("recyclable_items", sa.Column("pickup_id", sa.Integer(), sa.ForeignKey("pickups.id")),
         sa.Column("quantity", sa.Integer()), sa.Column("collected_weight", sa.Float()))
    op.create_index("ix_recyclable_items_pickup_id", "recyclable_items", ["pickup_id"])
    op.create_table(
        "item_photos",
        sa.Column("item_id", sa.Integer(), sa.ForeignKey("recyclable_items.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("data", sa.LargeBinary(), nullable=False), sa.Column("content_type", sa.String(40), nullable=False))

    op.create_table(
        "admins", sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("email", sa.String(300), nullable=False, unique=True),
        sa.Column("password", sa.String(256), nullable=False),
        sa.Column("token_version", sa.Integer(), nullable=False, server_default="0"), _created())
    op.create_table(
        "email_tokens", sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("role", sa.String(10), nullable=False), sa.Column("account_id", sa.Integer(), nullable=False),
        sa.Column("purpose", sa.String(20), nullable=False), sa.Column("code_hash", sa.String(64), nullable=False),
        sa.Column("new_email", sa.String(300)),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("expires_at", TZ, nullable=False), _created())
    op.create_index("ix_email_tokens_account_id", "email_tokens", ["account_id"])
    op.create_index("ix_email_tokens_code_hash", "email_tokens", ["code_hash"])
    op.create_table("login_attempts", sa.Column("id", sa.Integer(), primary_key=True),
                    sa.Column("key", sa.String(64), nullable=False), _created())
    op.create_index("ix_login_attempts_key", "login_attempts", ["key"])
    op.create_index("ix_login_attempts_created_at", "login_attempts", ["created_at"])
    op.create_table(
        "notifications", sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE")),
        sa.Column("company_id", sa.Integer(), sa.ForeignKey("companies.id", ondelete="CASCADE")),
        sa.Column("title", sa.String(160), nullable=False), sa.Column("body", sa.Text(), nullable=False),
        sa.Column("link", sa.String(200), nullable=False), _flag("read", False), _created())
    op.create_index("ix_notifications_user_id", "notifications", ["user_id"])
    op.create_index("ix_notifications_company_id", "notifications", ["company_id"])
    op.create_table(
        "contact_messages", sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(120), nullable=False), sa.Column("email", sa.String(300), nullable=False),
        sa.Column("topic", sa.String(40), nullable=False), sa.Column("message", sa.Text(), nullable=False),
        _flag("resolved", False), _created())
    op.create_table(
        "error_events", sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("source", sa.String(10), nullable=False), sa.Column("path", sa.String(200), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("count", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("last_seen", TZ, server_default=sa.func.now()))
    op.create_table(
        "page_views", sa.Column("day", sa.Date(), primary_key=True), sa.Column("path", sa.String(120), primary_key=True),
        sa.Column("views", sa.Integer(), nullable=False, server_default="0"))

    _move_old_pickups()


def _move_old_pickups() -> None:
    """The old version kept one status per item. Give each item that has a company its own pickup."""
    op.execute("UPDATE recyclable_items SET type = lower(trim(type)) WHERE type <> lower(trim(type))")
    op.execute("""UPDATE recyclable_items i SET company_id = r.company_id
                  FROM (SELECT DISTINCT ON (recyclable_item_id) recyclable_item_id, company_id FROM requests
                        WHERE company_id IS NOT NULL ORDER BY recyclable_item_id, id DESC) r
                  WHERE r.recyclable_item_id = i.id AND i.company_id IS NULL AND i.status = 'pending'""")
    # A date without a company was never a real booking, so the item goes back on the user's list.
    op.execute("""UPDATE recyclable_items SET status = 'pending', scheduled_date = NULL
                  WHERE company_id IS NULL AND status IS DISTINCT FROM 'collected'""")
    op.execute("ALTER TABLE pickups ADD COLUMN _item integer")
    op.execute("""
        INSERT INTO pickups (user_id, company_id, status, preferred_at, scheduled_at, collected_at, address, area, phone, _item)
        SELECT i.user_id, i.company_id, s.status, i.scheduled_date AT TIME ZONE 'Asia/Beirut',
               CASE WHEN s.status IN ('scheduled', 'collected') THEN i.scheduled_date AT TIME ZONE 'Asia/Beirut' END,
               CASE WHEN s.status = 'collected' THEN coalesce(i.scheduled_date, i.date) AT TIME ZONE 'Asia/Beirut' END,
               coalesce(u.location, ''), '', u.phone_number, i.id
        FROM recyclable_items i JOIN users u ON u.id = i.user_id
        CROSS JOIN LATERAL (SELECT CASE
            WHEN i.status = 'collected' THEN 'collected'
            WHEN i.status = 'scheduled' AND i.scheduled_date IS NOT NULL THEN 'scheduled'
            WHEN i.status IN ('assigned', 'accepted') THEN 'accepted'
            ELSE 'requested' END AS status) s
        WHERE i.company_id IS NOT NULL""")
    op.execute("""UPDATE recyclable_items i SET pickup_id = p.id, status = p.status FROM pickups p WHERE p._item = i.id""")
    # Nobody confirmed the weight of old collections, so they are kept in the history without points.
    op.execute("""INSERT INTO pickup_events (pickup_id, status, actor, note)
                  SELECT id, status, 'system', 'Moved from the earlier version of EcoCollect' FROM pickups""")
    op.execute("ALTER TABLE pickups DROP COLUMN _item")


def downgrade() -> None:
    """Goes back to the old tables. Everything recorded only in the new ones is lost, so back up first."""
    op.execute("UPDATE recyclable_items SET status = 'pending' WHERE status = 'requested'")
    op.execute("UPDATE recyclable_items SET status = 'assigned' WHERE status = 'accepted'")
    for table in NEW_TABLES:
        op.drop_table(table)
    for column in ("collected_weight", "quantity", "pickup_id"):
        op.drop_column("recyclable_items", column)
    op.drop_table("pickups")
    for column in ("created_at", "token_version", "email_updates", "on_leaderboard", "is_active", "email_verified", "area"):
        op.drop_column("users", column)
    for column in ("created_at", "token_version", "email_updates", "is_active", "email_verified", "approval",
                   "opening_hours", "materials", "areas", "description", "address", "phone_number"):
        op.drop_column("companies", column)
