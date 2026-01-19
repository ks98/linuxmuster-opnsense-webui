# cp_sessions.py
import logging

from jadi import component
from aj.auth import authorize, AuthenticationService
from aj.api.http import get, post, HttpPlugin
from aj.api.endpoint import endpoint

# Required module import
from linuxmusterOPNsense.LinuxmusterOPNsenseAPI import LinuxmusterOPNsenseAPI

logger = logging.getLogger(__name__)


def _get_school(context):
    try:
        user = context.identity
        profile = AuthenticationService.get(context).get_provider().get_profile(user)
    except Exception:
        logger.exception("Failed to load user profile")
        return None, {"error": "Benutzerprofil konnte nicht geladen werden."}

    school = profile.get('activeSchool')
    if not school:
        return None, {"error": "Benutzerprofil unvollständig."}

    return school, None


@component(HttpPlugin)
class CaptivePortalHandler(HttpPlugin):
    """
    Provides the following endpoints:
      1) GET  /api/lmn_opnsense/cp_sessions
      2) POST /api/lmn_opnsense/cp_sessions/kill_session
      3) POST /api/lmn_opnsense/cp_sessions/kill_user
    """

    def __init__(self, context):
        self.context = context

    # --------------------------------------------------------------
    # 1) List Captive Portal sessions
    # --------------------------------------------------------------
    @get(r'/api/lmn_opnsense/cp_sessions')
    @authorize('lm:opnsense:cp-list-sessions')
    @endpoint(api=True)
    def list_sessions(self, http_context):
        """
        GET with query params such as:
          /api/lmn_opnsense/cp_sessions?school=<SCHOOL>&search=<STRING>&zone=0,1&current=1&rowCount=10
        """
        params = http_context.query
        search = params.get('search', '')


        school, error = _get_school(self.context)
        if error:
            return error


        # current (page) and rowCount (items per page)
        try:
            current_page = int(params.get('current', 1))
            row_count = int(params.get('rowCount', -1))  # -1 means "all"
        except ValueError:
            return {"error": "Ungültige Werte für current oder rowCount"}

        # zone=0,1,... => parse them as a list of ints
        zone_str = params.get('zone', '').strip()
        selected_zones = []
        if zone_str:
            try:
                selected_zones = [
                    int(z.strip()) for z in zone_str.split(',') if z.strip()
                ]
            except ValueError:
                return {"error": "Fehler beim Parsen des Wertes 'zone'. Beispiel: &zone=0,1"}

        # Initialize API
        try:
            api = LinuxmusterOPNsenseAPI(school_name=school)
        except Exception:
            logger.exception("Failed to load school configuration for %s", school)
            return {"error": "Fehler beim Laden der Schulkonfiguration."}

        # Query sessions
        try:
            sessions = api.search_captive_sessions(
                current=current_page,
                rowCount=row_count,
                searchPhrase=search,
                selected_zones=selected_zones
            )
        except Exception:
            logger.exception("Failed to search captive sessions")
            return {"error": "Fehler bei der Sitzungssuche."}

        # Typically, `sessions` is a dict with:
        # { "total": ..., "rowCount": ..., "current": ..., "rows": [...] }
        return sessions

    # --------------------------------------------------------------
    # 2) Disconnect a single session
    # --------------------------------------------------------------
    @post(r'/api/lmn_opnsense/cp_sessions/kill_session')
    @authorize('lm:opnsense:cp-kill-session')
    @endpoint(api=True)
    def kill_session(self, http_context):
        """
        Expects JSON body:
          {
            "school": "default-school",
            "kill_sessionid": "ABCDEF123"
          }
        """
        data = http_context.json_body()
        if not isinstance(data, dict):
            return {"error": "Ungültiger Request-Body."}
        kill_sessionid = data.get('kill_sessionid', '')

        school, error = _get_school(self.context)
        if error:
            return error

        if not kill_sessionid:
            return {"error": "Parameter 'kill_sessionid' ist leer oder fehlt."}

        try:
            api = LinuxmusterOPNsenseAPI(school_name=school)
        except Exception:
            logger.exception("Failed to load school configuration for %s", school)
            return {"error": "Fehler beim Laden der Schulkonfiguration."}

        # Disconnect session
        try:
            res = api.disconnect_captive_session(kill_sessionid)
            return {
                "message": f"Die Sitzung '{kill_sessionid}' wurde getrennt.",
                "api_response": res
            }
        except Exception:
            logger.exception("Failed to disconnect session %s", kill_sessionid)
            return {"error": "Fehler beim Trennen der Sitzung."}

    # --------------------------------------------------------------
    # 3) Disconnect all sessions of a given user
    # --------------------------------------------------------------
    @post(r'/api/lmn_opnsense/cp_sessions/kill_user')
    @authorize('lm:opnsense:cp-kill-user')
    @endpoint(api=True)
    def kill_user(self, http_context):
        """
        Expects JSON body:
          {
            "school": "default-school",
            "kill_username": "rabe",
            "zone": [0,1]
          }
        """
        data = http_context.json_body()
        if not isinstance(data, dict):
            return {"error": "Ungültiger Request-Body."}
        kill_username = data.get('kill_username', '')
        zone_list = data.get('zone', [])

        school, error = _get_school(self.context)
        if error:
            return error
        if not kill_username:
            return {"error": "Parameter 'kill_username' ist leer oder fehlt."}

        try:
            zone_list = [int(z) for z in zone_list]
        except (TypeError, ValueError):
            return {"error": "Ungültiger Wert für 'zone'."}

        # Initialize API
        try:
            api = LinuxmusterOPNsenseAPI(school_name=school)
        except Exception:
            logger.exception("Failed to load school configuration for %s", school)
            return {"error": "Fehler beim Laden der Schulkonfiguration."}

        # Find sessions
        try:
            sessions = api.search_captive_sessions(
                current=1,
                rowCount=-1,
                searchPhrase=kill_username,
                selected_zones=zone_list
            )
        except Exception:
            logger.exception("Failed to search captive sessions for %s", kill_username)
            return {"error": "Fehler bei der Sitzungssuche."}

        disconnect_count = 0
        if "rows" in sessions:
            for s in sessions["rows"]:
                if s.get("userName") == kill_username:
                    sid = s.get("sessionId")
                    if sid:
                        try:
                            api.disconnect_captive_session(sid)
                            disconnect_count += 1
                        except Exception:
                            logger.warning("Failed to disconnect session %s", sid, exc_info=True)

        return {
            "message": f"{disconnect_count} Sitzung(en) für Benutzer '{kill_username}' wurden getrennt."
        }
