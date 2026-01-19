// Angular routing for the plugin
angular.module('lmn.opnsense').config(($routeProvider) => {
    $routeProvider.when('/view/lmn/opnsense', {
        templateUrl: '/lmn_opnsense:resources/partial/index.html',
        controller: 'Lmn_opnsenseIndexController',
    });

    $routeProvider.when('/view/lmn/opnsense/cp_sessions', {
        templateUrl: '/lmn_opnsense:resources/partial/cp_sessions.html',
        controller: 'LmnOPNsenseCpSessionsController',
    });

    $routeProvider.when('/view/lmn/opnsense/vouchers', {
        templateUrl: '/lmn_opnsense:resources/partial/cp_vouchers.html',
        controller: 'LmnOPNsenseVouchersController',
    });
});
