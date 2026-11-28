# Profound.js Swagger Stats

This module, `profoundjs-swagger-stats`, extends swagger-stats package as a dependency-free npm module.
This package is designed to only be used internally by the Profound.js Server Framework.


## Prometheus metrics (optional)

Starting with version 3.0.0, `prom-client` is an optional peer dependency and is not installed automatically.

* Without `prom-client`, API statistics, the dashboard UX and authentication work as before.
  Prometheus metrics are not collected: `<uriPath>/metrics` responds with HTTP `501`,
  `getPromStats()` resolves to an empty string and `getPromClient()` returns `null`.
* To enable Prometheus metrics, install `prom-client` (versions 10 to 15) in the application,
  for example `npm install prom-client` in the Profound.js installation directory, and restart.
  The sample Grafana dashboards in `dashboards/prometheus` require this.

## Requirements

Node.js 20 or higher.
