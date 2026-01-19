// cpsessions.controller.es
angular.module('lmn.opnsense').controller('LmnOPNsenseCpSessionsController', function($scope, $http, pageTitle, gettext, notify) {
    pageTitle.set(gettext('OPNsense Captive Portal'));

    // There's no user input for "school" in the HTML form; it is loaded via an API call

    // Filters for the search phrase and zone
    $scope.search = "";
    $scope.zone   = "";

    // Pagination config
    $scope.pagination = {
      current: 1,
      rowCount: 10
    };

    // Results
    $scope.sessions = [];
    $scope.total = 0;
    $scope.totalPages = 1;

    // This function formats a Unix timestamp into a human-readable local date/time
    $scope.formatTimestamp = function (ts) {
      if (!ts) return '';

      let floatVal = parseFloat(ts);

      if (isNaN(floatVal)) return ts;

      let dateObj = new Date(floatVal * 1000);

      return dateObj.toLocaleString();
    };

    // 2) List sessions (GET)
    $scope.listSessions = function() {
      let url = "/api/lmn_opnsense/cp_sessions"
        + "?search=" + encodeURIComponent($scope.search)
        + "&current=" + encodeURIComponent($scope.pagination.current)
        + "&rowCount=" + encodeURIComponent($scope.pagination.rowCount);

      if ($scope.zone) {
        url += "&zone=" + encodeURIComponent($scope.zone);
      }

      $http.get(url).then(function(resp) {
        if (resp.data.error) {
          notify.error(resp.data.error);
          $scope.sessions = [];
          $scope.total = 0;
          $scope.totalPages = 1;
        } else {
          $scope.sessions = resp.data.rows || [];
          $scope.total = resp.data.total || 0;
          if ($scope.pagination.rowCount > 0) {
            $scope.totalPages = Math.ceil($scope.total / $scope.pagination.rowCount);
            if ($scope.totalPages < 1) {
              $scope.totalPages = 1;
            }
          } else {
            // rowCount = -1 => all
            $scope.totalPages = 1;
          }
        }
      }, function(err) {
        notify.error("Fehler beim Auflisten der Sitzungen: " + (err.data || err.statusText));
      });
    };

    // Pagination: previous page
    $scope.prevPage = function() {
      if ($scope.pagination.current > 1) {
        $scope.pagination.current--;
        $scope.listSessions();
      }
    };

    // Pagination: next page
    $scope.nextPage = function() {
      if ($scope.pagination.current < $scope.totalPages) {
        $scope.pagination.current++;
        $scope.listSessions();
      }
    };

    // Disconnect one session
    $scope.killSession = function(sessionId) {
      if (!sessionId) return;
      let body = {
        kill_sessionid: sessionId
      };
      $http.post("/api/lmn_opnsense/cp_sessions/kill_session", body).then(function(resp) {
        if (resp.data.error) {
          notify.error(resp.data.error);
        } else {
          notify.info(resp.data.message || "Die Sitzung wurde getrennt.");
          $scope.listSessions();
        }
      }, function(err) {
        notify.error("Fehler beim Trennen der Sitzung: " + (err.data || err.statusText));
      });
    };

    // Disconnect all sessions of a specific user
    $scope.killUser = function(username) {
      if (!username) return;
      let zoneArray = [];
      if ($scope.killUserZone) {
        zoneArray = $scope.killUserZone
          .split(",")
          .map(z => parseInt(z.trim()))
          .filter(x => !isNaN(x));
      }

      let body = {
        kill_username: username,
        zone: zoneArray
      };
      $http.post("/api/lmn_opnsense/cp_sessions/kill_user", body).then(function(resp) {
        if (resp.data.error) {
          notify.error(resp.data.error);
        } else {
          notify.info(resp.data.message || "Die Sitzungen des Benutzers wurden getrennt.");
          $scope.listSessions();
        }
      }, function(err) {
        notify.error("Fehler beim Trennen des Benutzers: " + (err.data || err.statusText));
      });
    };

    // On startup, load school (which then triggers listSessions)
    $scope.listSessions();
});
