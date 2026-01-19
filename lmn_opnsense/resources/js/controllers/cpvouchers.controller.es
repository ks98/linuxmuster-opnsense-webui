// cpvouchers.controller.es
angular.module('lmn.opnsense').controller('LmnOPNsenseVouchersController', function($scope, $http, pageTitle, gettext, notify) {
    pageTitle.set(gettext('WLAN-Vouchers'));

    // This function formats a Unix timestamp into a human-readable local date/time
    $scope.formatTimestamp = function (ts) {
      if (!ts) return '';

      let floatVal = parseFloat(ts);

      if (isNaN(floatVal)) return ts;

      let dateObj = new Date(floatVal * 1000);

      return dateObj.toLocaleString();
    };

    
    // Time units for the dropdown
    $scope.timeUnits = [
      { label: 'Minuten', value: 'm', factor: 60 },
      { label: 'Stunden', value: 'h', factor: 3600 },
      { label: 'Tage', value: 'd', factor: 86400 },
    ];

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
    $scope.toHumanTime = function(sec) {
      if (!sec || sec <= 0) {
        return 'nie';
      }
      if (sec % 86400 === 0) {
        return (sec / 86400) + 'd';
      }
      if (sec % 3600 === 0) {
        return (sec / 3600) + 'h';
      }
      if (sec % 60 === 0) {
        return (sec / 60) + 'm';
      }
      return sec + 's';
    };

    // -----------------------------------------------------------
    // List all vouchers in this user's group
    $scope.listVouchers = function() {
      const url = "/api/lmn_opnsense/vouchers";
      $http.get(url).then(function(resp) {
        if (resp.data.error) {
          notify.error(resp.data.error);
          $scope.vouchers = [];
        } else {
          $scope.vouchers = resp.data.vouchers || [];
        }
      }, function(err) {
        notify.error("Fehler beim Auflisten der Vouchers: " + (err.data || err.statusText));
      });
    };

    // -----------------------------------------------------------
    // Create new vouchers => including password
    $scope.createVouchers = function() {
      const validity_sec = convertToSeconds($scope.voucher.validityValue, $scope.voucher.validityUnit);
      const expiry_sec   = convertToSeconds($scope.voucher.expiryValue,   $scope.voucher.expiryUnit);

      const body = {
        count: $scope.voucher.count,
        validity_sec: validity_sec,
        expiry_sec: expiry_sec
      };

      $http.post("/api/lmn_opnsense/vouchers/create", body).then(function(resp) {
        if (resp.data.error) {
          notify.error(resp.data.error);
        } else {
          notify.info("Vouchers wurden erstellt!");
          // resp.data.created => newly created vouchers (including passwords)
          $scope.createdVouchers = resp.data.created || [];
          // Refresh the list
          $scope.listVouchers();
        }
      }, function(err) {
        notify.error("Fehler beim Erstellen der Vouchers: " + (err.data || err.statusText));
      });
    };

    // -----------------------------------------------------------
    // Download CSV of newly created vouchers
    // Semicolon-separated, fields in quotes
    $scope.downloadCSV = function() {
      if (!$scope.createdVouchers || $scope.createdVouchers.length === 0) {
        notify.error("Keine neu erstellten Vouchers vorhanden.");
        return;
      }

      function sanitizeCsvValue(value) {
        if (value === null || value === undefined) return '';
        let str = String(value);
        if (/^\s*[=+\-@]/.test(str)) {
          str = "'" + str;
        }
        return str.replace(/"/g, '""');
      }

      function toCsvField(value) {
        return `"${sanitizeCsvValue(value)}"`;
      }

      let csv = '"Benutzername";"Passwort";"Gültigkeit";"Ablauf"\n';
      $scope.createdVouchers.forEach((v) => {
        let valStr = $scope.toHumanTime(v.validity);
        let expStr = $scope.toHumanTime(v.expirytime);
        let row = [
          v.username,
          v.password || '',
          valStr,
          expStr
        ].map(toCsvField).join(';');
        csv += row + "\n";
      });

      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'vouchers.csv');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    };

    // -----------------------------------------------------------
    // Expire a single voucher
    $scope.expireVoucher = function(voucherUsername) {
      const body = { username: voucherUsername };
      $http.post("/api/lmn_opnsense/vouchers/expire", body).then(function(resp) {
        if (resp.data.error) {
          notify.error(resp.data.error);
        } else {
          notify.info(resp.data.message || ("Voucher " + voucherUsername + " ist abgelaufen."));
          $scope.listVouchers();
        }
      }, function(err) {
        notify.error("Fehler beim Ablaufenlassen des Vouchers: " + (err.data || err.statusText));
      });
    };

    // -----------------------------------------------------------
    // Drop the entire group of vouchers
    $scope.dropGroup = function() {
      if (!confirm("Wirklich alle Ihre Vouchers löschen?")) {
        return;
      }
      const body = {};
      $http.post("/api/lmn_opnsense/vouchers/drop_group", body).then(function(resp) {
        if (resp.data.error) {
          notify.error(resp.data.error);
        } else {
          notify.info(resp.data.message || "Alle Ihre Vouchers wurden gelöscht.");
          $scope.vouchers = [];
          $scope.createdVouchers = [];
        }
      }, function(err) {
        notify.error("Fehler beim Löschen der Gruppe: " + (err.data || err.statusText));
      });
    };

    // On load, get the existing vouchers
    $scope.listVouchers();
});
