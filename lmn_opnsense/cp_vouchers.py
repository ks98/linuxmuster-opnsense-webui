# cp_vouchers.py
import logging

from jadi import component
from aj.auth import authorize, AuthenticationService
from aj.api.http import get, post, HttpPlugin
from aj.api.endpoint import endpoint

from linuxmusterOPNsense.LinuxmusterOPNsenseAPI import LinuxmusterOPNsenseAPI

logger = logging.getLogger(__name__)

MAX_VOUCHER_COUNT = 500
MAX_DURATION_SECONDS = 60 * 60 * 24 * 365 * 5


def _get_school_and_group(context):
    try:
        user = context.identity
        profile = AuthenticationService.get(context).get_provider().get_profile(user)
    except Exception:
        logger.exception("Failed to load user profile")
        return None, None, {"error": "Benutzerprofil konnte nicht geladen werden."}

    school = profile.get('activeSchool')
    group = profile.get('sAMAccountName')
    if not school or not group:
        return None, None, {"error": "Benutzerprofil unvollständig."}

    return school, group, None


def _parse_int(value, field, min_value, max_value, allow_zero=False):
    try:
        if isinstance(value, bool):
            raise ValueError
        if isinstance(value, float):
            if not value.is_integer():
                raise ValueError
            parsed = int(value)
        else:
            parsed = int(value)
    except (TypeError, ValueError):
        return None, f"Ungültiger Wert für '{field}'."

    if allow_zero and parsed == 0:
        return parsed, None
    if parsed < min_value or (max_value is not None and parsed > max_value):
        if allow_zero:
            return None, f"Ungültiger Wert für '{field}' (0 oder {min_value}-{max_value})."
        return None, f"Ungültiger Wert für '{field}' ({min_value}-{max_value})."
    return parsed, None


@component(HttpPlugin)
class VouchersHandler(HttpPlugin):
    """
    REST endpoints for voucher management.
    We use this approach:
      - group = <username> of the currently logged-in user
      - school = taken from /api/lmn/activeschool or from an explicit param
    """

    def __init__(self, context):
        self.context = context

    # ------------------------------------------------
    # 1) List vouchers (all in a specific group)
    # ------------------------------------------------
    @get(r'/api/lmn_opnsense/vouchers')
    @authorize('lm:opnsense:cp-list-vouchers')
    @endpoint(api=True)
    def list_vouchers(self, http_context):
        """
        GET /api/lmn_opnsense/vouchers?school=<SCHOOL>&group=<GROUP>
        group will default to the username if not otherwise specified.
        """
        school, group, error = _get_school_and_group(self.context)
        if error:
            return error

        # Initialize API
        try:
            api = LinuxmusterOPNsenseAPI(school_name=school)
        except Exception:
            logger.exception("Failed to load school configuration for %s", school)
            return {"error": "Fehler beim Laden der Schulkonfiguration."}

        # List vouchers in that group
        try:
            vouchers = api.list_vouchers_in_group(group)
            return {"vouchers": vouchers}
        except Exception:
            logger.exception("Failed to list vouchers for group %s", group)
            return {"error": "Fehler beim Lesen der Vouchers."}

    # ------------------------------------------------
    # 2) Create new vouchers
    # ------------------------------------------------
    @post(r'/api/lmn_opnsense/vouchers/create')
    @authorize('lm:opnsense:cp-create-vouchers')
    @endpoint(api=True)
    def create_vouchers(self, http_context):
        """
        POST /api/lmn_opnsense/vouchers/create
        JSON body example:
        {
          "school": "default-school",
          "group":  "theUser",
          "count":  5,
          "validity_sec": 14400,
          "expiry_sec": 0
        }
        Returns a list of newly created vouchers with passwords.
        """
        data = http_context.json_body()
        if not isinstance(data, dict):
            return {"error": "Ungültiger Request-Body."}

        school, group, error = _get_school_and_group(self.context)
        if error:
            return error

        count, err = _parse_int(data.get('count', 1), 'count', 1, MAX_VOUCHER_COUNT)
        if err:
            return {"error": err}

        validity, err = _parse_int(
            data.get('validity_sec', 14400),
            'validity_sec',
            1,
            MAX_DURATION_SECONDS
        )
        if err:
            return {"error": err}

        expiry, err = _parse_int(
            data.get('expiry_sec', 0),
            'expiry_sec',
            1,
            MAX_DURATION_SECONDS,
            allow_zero=True
        )
        if err:
            return {"error": err}

        try:
            api = LinuxmusterOPNsenseAPI(school_name=school)
        except Exception:
            logger.exception("Failed to load school configuration for %s", school)
            return {"error": "Fehler beim Laden der Schulkonfiguration."}

        try:
            result = api.create_vouchers(
                group=group,
                validity_seconds=validity,
                expiry_seconds=expiry,
                count=count
            )
            # result is a list of { username, password, ... }
            return {"created": result}
        except Exception:
            logger.exception("Failed to create vouchers for group %s", group)
            return {"error": "Fehler beim Erstellen von Vouchers."}

    # ------------------------------------------------
    # 3) Expire/delete a single voucher
    # ------------------------------------------------
    @post(r'/api/lmn_opnsense/vouchers/expire')
    @authorize('lm:opnsense:cp-voucher-drop')
    @endpoint(api=True)
    def expire_voucher(self, http_context):
        """
        POST /api/lmn_opnsense/vouchers/expire
        JSON body:
        {
          "school": "default-school",
          "username": "AbC"
        }
        Calls api.expire_voucher("AbC").
        """
        data = http_context.json_body()
        if not isinstance(data, dict):
            return {"error": "Ungültiger Request-Body."}

        school, group, error = _get_school_and_group(self.context)
        if error:
            return error

        username = data.get('username', '').strip()
        if not username:
            return {"error": "Kein Voucher-Username angegeben."}

        try:
            api = LinuxmusterOPNsenseAPI(school_name=school)
        except Exception:
            logger.exception("Failed to load school configuration for %s", school)
            return {"error": "Fehler beim Laden der Schulkonfiguration."}

        try:
            vouchers = api.list_vouchers_in_group(group)
            voucher_usernames = {
                v.get("username") for v in vouchers if isinstance(v, dict)
            }
        except Exception:
            logger.exception("Failed to verify voucher group for %s", group)
            return {"error": "Fehler beim Prüfen der Voucher-Gruppe."}

        if username not in voucher_usernames:
            return {"error": "Voucher gehört nicht zu Ihrer Gruppe."}

        try:
            ret = api.expire_voucher(username)
            return {
                "message": f"Voucher '{username}' ist abgelaufen.",
                "api_response": ret
            }
        except Exception:
            logger.exception("Failed to expire voucher %s for group %s", username, group)
            return {"error": "Fehler beim Ablaufenlassen des Vouchers."}

    # ------------------------------------------------
    # 4) Drop all vouchers of a group
    # ------------------------------------------------
    @post(r'/api/lmn_opnsense/vouchers/drop_group')
    @authorize('lm:opnsense:cp-voucher-drop')
    @endpoint(api=True)
    def drop_group(self, http_context):
        """
        POST /api/lmn_opnsense/vouchers/drop_group
        JSON body:
        {
          "school": "default-school",
          "group": "theUser"
        }
        Deletes all vouchers in that group.
        """
        data = http_context.json_body()
        if not isinstance(data, dict):
            return {"error": "Ungültiger Request-Body."}

        school, group, error = _get_school_and_group(self.context)
        if error:
            return error

        try:
            api = LinuxmusterOPNsenseAPI(school_name=school)
        except Exception:
            logger.exception("Failed to load school configuration for %s", school)
            return {"error": "Fehler beim Laden der Schulkonfiguration."}

        try:
            ret = api.drop_voucher_group(group)
            return {
                "message": f"Alle Ihre Vouchers wurden gelöscht (Gruppe '{group}').",
                "api_response": ret
            }
        except Exception:
            logger.exception("Failed to drop voucher group %s", group)
            return {"error": "Fehler beim Löschen der Gruppe."}
