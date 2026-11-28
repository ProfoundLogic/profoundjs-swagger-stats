'use strict';
// PJS: prom-client is an optional peer dependency.
// Verify Prometheus metrics still work when prom-client IS installed (devDependency).

const chai = require('chai');
chai.should();
const expect = chai.expect;
const supertest = require('supertest');
const express = require('express');
const promClient = require('prom-client');

const swStats = require('../lib');
const swsMetrics = require('../lib/swsmetrics');

describe('prom-client installed', function () {

    this.timeout(10000);

    let app = null;

    before(function () {
        app = express();
        app.use(swStats.getMiddleware({
            name: 'swagger-stats-prom',
            uriPath: '/swagger-stats'
        }));
        app.get('/v2/ok', function (req, res) {
            res.status(200).json({ ok: true });
        });
    });

    after(function () {
        swStats.stop();
    });

    it('should use the installed prom-client', function () {
        expect(swsMetrics.isPrometheusEnabled()).to.equal(true);
        expect(swStats.getPromClient()).to.equal(promClient);
    });

    it('should return Prometheus metrics with request counters', async function () {
        await supertest(app).get('/v2/ok').expect(200);
        await supertest(app).get('/v2/ok').expect(200);
        const res = await supertest(app).get('/swagger-stats/metrics')
            .expect(200)
            .expect('Content-Type', /plain/);
        res.text.should.match(/^api_all_request_total 2$/m);
        res.text.should.match(/^api_all_success_total 2$/m);
        res.text.should.contain('nodejs_process_memory_rss_bytes');
    });

    it('getPromStats should return Prometheus metrics', async function () {
        const result = await swStats.getPromStats();
        result.should.match(/^api_all_request_total 2$/m);
    });
});
