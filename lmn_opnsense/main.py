from jadi import component
from aj.auth import PermissionProvider
from aj.plugins.core.api.sidebar import SidebarItemProvider


@component(SidebarItemProvider)
class ItemProvider(SidebarItemProvider):
    def __init__(self, context):
        pass

    def provide(self):
        return [
            {
                # This entry goes to the sidebar under "devicemanagement"
                'attach': 'category:devicemanagement',
                'name': 'WLAN Sitzungen',
                # https://fontawesome.com/icons/ example icon
                'icon': 'rss-square',
                'url': '/view/lmn/opnsense/cp_sessions',
                'children': []
            },
            {
                'attach': 'category:class',
                'name': 'WLAN Vouchers',
                'icon': 'ticket',  # e.g. fa-ticket
                'url': '/view/lmn/opnsense/vouchers',
                'children': []
            }
        ]


@component(PermissionProvider)
class Permissions(PermissionProvider):
    def provide(self):
        return [
            {
                'id': 'lm:opnsense:cp-list-sessions',
                'name': 'Liste aller Captive Portal Sitzungen',
                'default': False,
            },
            {
                'id': 'lm:opnsense:cp-kill-session',
                'name': 'Captive Portal Sitzung trennen',
                'default': False,
            },
            {
                'id': 'lm:opnsense:cp-kill-user',
                'name': 'Alle Sitzungen eines Benutzers trennen',
                'default': False,
            },
            {
                'id': 'lm:opnsense:cp-list-vouchers',
                'name': 'Vouchers auflisten',
                'default': False,
            },
            {
                'id': 'lm:opnsense:cp-create-vouchers',
                'name': 'Vouchers erstellen',
                'default': False,
            },
            {
                'id': 'lm:opnsense:cp-voucher-drop',
                'name': 'Vouchercodes löschen',
                'default': False,
            },
        ]
