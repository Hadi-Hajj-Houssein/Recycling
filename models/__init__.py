"""Importing this package registers every table."""
from models.user import User
from models.company import Company
from models.Add_Recyclable import Recyclables
from models.Recyclables import ItemPhoto, Recyclable_Item
from models.user_total_recycled import UserTotalRecycled
from models.requests import Request
from models.pickup import Pickup, PickupEvent, PointEntry
from models.account import Admin, EmailToken, LoginAttempt
from models.support import ContactMessage, ErrorEvent, Notification, PageView
