/* swagger-stats optional prom-client adapter */

'use strict';

const debug = require('debug')('sws:promclient');

// prom-client is an optional peer dependency.
// Prometheus metrics are only collected and exposed when the application installs prom-client.
// When it can not be loaded, this module exports null and swagger-stats uses no-op metrics.
let promClient = null;
try {
    promClient = require('prom-client');
} catch (e) {
    debug('prom-client is not available, Prometheus metrics are disabled: %s', e && e.message);
    promClient = null;
}

module.exports = promClient;
