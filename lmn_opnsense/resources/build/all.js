'use strict';

// the module should depend on 'core' to use the stock services & components
angular.module('lmn.opnsense', ['core']);


'use strict';

// Angular routing for the plugin
angular.module('lmn.opnsense').config(function ($routeProvider) {
    $routeProvider.when('/view/lmn/opnsense', {
        templateUrl: '/lmn_opnsense:resources/partial/index.html',
        controller: 'Lmn_opnsenseIndexController'
    });

    $routeProvider.when('/view/lmn/opnsense/cp_sessions', {
        templateUrl: '/lmn_opnsense:resources/partial/cp_sessions.html',
        controller: 'LmnOPNsenseCpSessionsController'
    });

    $routeProvider.when('/view/lmn/opnsense/vouchers', {
        templateUrl: '/lmn_opnsense:resources/partial/cp_vouchers.html',
        controller: 'LmnOPNsenseVouchersController'
    });
});


'use strict';

// index.controller.es
// Basic controller for the index view
angular.module('lmn.opnsense').controller('Lmn_opnsenseIndexController', function ($scope, $http, pageTitle, gettext, notify) {
    // No special logic here currently
});


'use strict';

// cpsessions.controller.es
angular.module('lmn.opnsense').controller('LmnOPNsenseCpSessionsController', function ($scope, $http, pageTitle, gettext, notify) {
  pageTitle.set(gettext('OPNsense Captive Portal'));

  // There's no user input for "school" in the HTML form; it is loaded via an API call

  // Filters for the search phrase and zone
  $scope.search = "";
  $scope.zone = "";

  // Pagination config
  $scope.pagination = {
    current: 1,
    rowCount: 10
  };

  // Results
  $scope.sessions = [];
  $scope.total = 0;
  $scope.totalPages = 1;

  // 2) List sessions (GET)
  $scope.listSessions = function () {
    var url = "/api/lmn_opnsense/cp_sessions" + "?search=" + encodeURIComponent($scope.search) + "&current=" + encodeURIComponent($scope.pagination.current) + "&rowCount=" + encodeURIComponent($scope.pagination.rowCount);

    if ($scope.zone) {
      url += "&zone=" + encodeURIComponent($scope.zone);
    }

    $http.get(url).then(function (resp) {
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
    }, function (err) {
      notify.error("Fehler beim Auflisten der Sitzungen: " + (err.data || err.statusText));
    });
  };

  // Pagination: previous page
  $scope.prevPage = function () {
    if ($scope.pagination.current > 1) {
      $scope.pagination.current--;
      $scope.listSessions();
    }
  };

  // Pagination: next page
  $scope.nextPage = function () {
    if ($scope.pagination.current < $scope.totalPages) {
      $scope.pagination.current++;
      $scope.listSessions();
    }
  };

  // Disconnect one session
  $scope.killSession = function (sessionId) {
    if (!sessionId) return;
    var body = {
      kill_sessionid: sessionId
    };
    $http.post("/api/lmn_opnsense/cp_sessions/kill_session", body).then(function (resp) {
      if (resp.data.error) {
        notify.error(resp.data.error);
      } else {
        notify.info(resp.data.message || "Die Sitzung wurde getrennt.");
        $scope.listSessions();
      }
    }, function (err) {
      notify.error("Fehler beim Trennen der Sitzung: " + (err.data || err.statusText));
    });
  };

  // Disconnect all sessions of a specific user
  $scope.killUser = function (username) {
    if (!username) return;
    var zoneArray = [];
    if ($scope.killUserZone) {
      zoneArray = $scope.killUserZone.split(",").map(function (z) {
        return parseInt(z.trim());
      }).filter(function (x) {
        return !isNaN(x);
      });
    }

    var body = {
      kill_username: username,
      zone: zoneArray
    };
    $http.post("/api/lmn_opnsense/cp_sessions/kill_user", body).then(function (resp) {
      if (resp.data.error) {
        notify.error(resp.data.error);
      } else {
        notify.info(resp.data.message || "Die Sitzungen des Benutzers wurden getrennt.");
        $scope.listSessions();
      }
    }, function (err) {
      notify.error("Fehler beim Trennen des Benutzers: " + (err.data || err.statusText));
    });
  };

  // On startup, load school (which then triggers listSessions)
  $scope.listSessions();
});


'use strict';

// cpvouchers.controller.es
angular.module('lmn.opnsense').controller('LmnOPNsenseVouchersController', function ($scope, $http, pageTitle, gettext, notify) {
  pageTitle.set(gettext('WLAN-Vouchers'));

  // Time units for the dropdown
  $scope.timeUnits = [{ label: 'Minuten', value: 'm', factor: 60 }, { label: 'Stunden', value: 'h', factor: 3600 }, { label: 'Tage', value: 'd', factor: 86400 }];

  // Fields for creating vouchers
  $scope.voucher = {
    count: 5,
    // Default validity: 4 hours
    validityValue: 4,
    validityUnit: 'h',
    // Default expiry: 30 days
    expiryValue: 30,
    expiryUnit: 'd'
  };

  // List of all vouchers (without passwords)
  $scope.vouchers = [];

  // Newly created vouchers (including passwords)
  $scope.createdVouchers = [];

  // Convert (numeric value + unit) to seconds
  function convertToSeconds(value, unit) {
    // If value=0 => "nie" (no expiration)
    if (!value || value <= 0) return 0;

    if (unit === 'm') {
      return value * 60;
    } else if (unit === 'h') {
      return value * 3600;
    } else if (unit === 'd') {
      return value * 86400;
    }
    // Default is seconds
    return value;
  }

  // Convert seconds to a simple "human" format
  // Example: 86400 => "1d", 3600 => "1h", 60 => "1m", or else "XXs"
  $scope.toHumanTime = function (sec) {
    if (!sec || sec <= 0) {
      return 'nie';
    }
    if (sec % 86400 === 0) {
      return sec / 86400 + 'd';
    }
    if (sec % 3600 === 0) {
      return sec / 3600 + 'h';
    }
    if (sec % 60 === 0) {
      return sec / 60 + 'm';
    }
    return sec + 's';
  };

  // -----------------------------------------------------------
  // List all vouchers in this user's group
  $scope.listVouchers = function () {
    var url = "/api/lmn_opnsense/vouchers";
    $http.get(url).then(function (resp) {
      if (resp.data.error) {
        notify.error(resp.data.error);
        $scope.vouchers = [];
      } else {
        $scope.vouchers = resp.data.vouchers || [];
      }
    }, function (err) {
      notify.error("Fehler beim Auflisten der Vouchers: " + (err.data || err.statusText));
    });
  };

  // -----------------------------------------------------------
  // Create new vouchers => including password
  $scope.createVouchers = function () {
    var validity_sec = convertToSeconds($scope.voucher.validityValue, $scope.voucher.validityUnit);
    var expiry_sec = convertToSeconds($scope.voucher.expiryValue, $scope.voucher.expiryUnit);

    var body = {
      count: $scope.voucher.count,
      validity_sec: validity_sec,
      expiry_sec: expiry_sec
    };

    $http.post("/api/lmn_opnsense/vouchers/create", body).then(function (resp) {
      if (resp.data.error) {
        notify.error(resp.data.error);
      } else {
        notify.info("Vouchers wurden erstellt!");
        // resp.data.created => newly created vouchers (including passwords)
        $scope.createdVouchers = resp.data.created || [];
        // Refresh the list
        $scope.listVouchers();
      }
    }, function (err) {
      notify.error("Fehler beim Erstellen der Vouchers: " + (err.data || err.statusText));
    });
  };

  // -----------------------------------------------------------
  // Download CSV of newly created vouchers
  // Semicolon-separated, fields in quotes
  $scope.downloadCSV = function () {
    if (!$scope.createdVouchers || $scope.createdVouchers.length === 0) {
      notify.error("Keine neu erstellten Vouchers vorhanden.");
      return;
    }

    var csv = '"Benutzername";"Passwort";"Gültigkeit";"Ablauf"\n';
    $scope.createdVouchers.forEach(function (v) {
      var valStr = $scope.toHumanTime(v.validity);
      var expStr = $scope.toHumanTime(v.expirytime);
      var row = [v.username, v.password || '', valStr, expStr].map(function (value) {
        return '"' + value + '"';
      }).join(';');
      csv += row + "\n";
    });

    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'vouchers.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // -----------------------------------------------------------
  // Expire a single voucher
  $scope.expireVoucher = function (voucherUsername) {
    var body = { username: voucherUsername };
    $http.post("/api/lmn_opnsense/vouchers/expire", body).then(function (resp) {
      if (resp.data.error) {
        notify.error(resp.data.error);
      } else {
        notify.info(resp.data.message || "Voucher " + voucherUsername + " ist abgelaufen.");
        $scope.listVouchers();
      }
    }, function (err) {
      notify.error("Fehler beim Ablaufenlassen des Vouchers: " + (err.data || err.statusText));
    });
  };

  // -----------------------------------------------------------
  // Drop the entire group of vouchers
  $scope.dropGroup = function () {
    if (!confirm("Wirklich alle Ihre Vouchers löschen?")) {
      return;
    }
    var body = {};
    $http.post("/api/lmn_opnsense/vouchers/drop_group", body).then(function (resp) {
      if (resp.data.error) {
        notify.error(resp.data.error);
      } else {
        notify.info(resp.data.message || "Alle Ihre Vouchers wurden gelöscht.");
        $scope.vouchers = [];
        $scope.createdVouchers = [];
      }
    }, function (err) {
      notify.error("Fehler beim Löschen der Gruppe: " + (err.data || err.statusText));
    });
  };

  // On load, get the existing vouchers
  $scope.listVouchers();
});


