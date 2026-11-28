'use strict';
// PJS: prom-client is an optional peer dependency.
// Verify swagger-stats works when prom-client is NOT installed.
// Must run in its own process (mocha per file), because prom-client is hidden before swagger-stats is loaded.

const Module = require('module');
const originalResolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
    if (request === 'prom-client') {
        const err = new Error("Cannot find module 'prom-client'");
        err.code = 'MODULE_NOT_FOUND';
        throw err;
    }
    return originalResolveFilename.call(this, request, parent, isMain, options);
};

const chai = require('chai');
chai.should();
const expect = chai.expect;
const supertest = require('supertest');
const express = require('express');

const swStats = require('../lib');
const swsPromClient = require('../lib/swsPromClient');
const swsMetrics = require('../lib/swsmetrics');
const swsUtil = require('../lib/swsUtil');

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('prom-client not installed', function () {

    this.timeout(10000);

    let app = null;
    let api = null;

    before(function () {
        app = express();
        app.use(swStats.getMiddleware({
            name: 'swagger-stats-noprom',
            uriPath: '/swagger-stats',
            authentication: true,
            onAuthenticate: function (req, username, password) {
                return (username === 'swagger-stats') && (password === 'swagger-stats');
            }
        }));
        app.get('/v2/ok', function (req, res) {
            res.status(200).json({ ok: true });
        });
        app.get('/v2/client_error', function (req, res) {
            res.status(404).send('not found');
        });
        app.get('/v2/server_error', function (req, res) {
            res.status(500).send('error');
        });
        const router = express.Router();
        router.get('/items/:id', function (req, res) {
            res.status(500).send('item error');
        });
        app.use('/v3', router);
        api = supertest.agent(app);
    });

    after(function () {
        swStats.stop();
        Module._resolveFilename = originalResolveFilename;
    });

    it('should load swagger-stats without prom-client', function () {
        expect(swsPromClient).to.equal(null);
        expect(swsMetrics.isPrometheusEnabled()).to.equal(false);
        expect(swStats.getMiddleware).to.be.a('function');
        expect(swStats.addPathSpecs).to.be.a('function');
        expect(swStats.removePathSpecs).to.be.a('function');
        expect(swStats.swsAuth.storeSessionID).to.be.a('function');
    });

    it('should create no-op Prometheus metrics', function () {
        const metrics = swsMetrics.getPrometheusMetrics('test_', swsMetrics.apiMetricsDefs);
        Object.keys(metrics).should.have.members(Object.keys(swsMetrics.apiMetricsDefs));
        const m = metrics.api_request_total;
        expect(m.name).to.equal('test_api_request_total');
        expect(() => m.labels('GET', '/x', 200).inc()).to.not.throw();
        expect(() => metrics.api_request_duration_milliseconds.labels('GET', '/x', 200).observe(5)).to.not.throw();
        const gauges = swsMetrics.getPrometheusMetrics('test_', swsMetrics.systemMetricsDefs);
        expect(() => gauges.nodejs_process_cpu_usage_percentage.set(1)).to.not.throw();
        const core = swsMetrics.getPrometheusMetrics('test_', swsMetrics.coreMetricsDefs);
        expect(() => { core.api_all_request_in_processing_total.inc(); core.api_all_request_in_processing_total.dec(); }).to.not.throw();
        expect(() => swsMetrics.clearPrometheusMetrics(metrics)).to.not.throw();
        expect(Object.keys(metrics)).to.have.length(0);
    });

    it('should track API requests', async function () {
        await api.get('/v2/ok').expect(200);
        await api.get('/v2/client_error').expect(404);
        await api.get('/v2/server_error').expect(500);
    });

    it('should redirect uriPath to uriPath/', async function () {
        const res = await supertest(app).get('/swagger-stats').expect(302);
        res.headers.location.should.equal('/swagger-stats/');
    });

    it('should use baseUrl + route path as api_path (Express router)', async function () {
        await api.get('/v3/items/123?x=1').expect(500);
        const res = await api.get('/swagger-stats/stats')
            .auth('swagger-stats', 'swagger-stats')
            .query({ fields: 'lasterrors' })
            .expect(200);
        const lastError = res.body.lasterrors[res.body.lasterrors.length - 1];
        lastError.api.path.should.equal('/v3/items/:id');
        lastError.http.request.route_path.should.equal('/v3/items/:id');
        lastError.http.request.query.should.deep.equal({ x: '1' });
    });

    it('should return 403 for stats without credentials', async function () {
        await supertest(app).get('/swagger-stats/stats').expect(403);
    });

    it('should return collected statistics and set a v4 session id cookie', async function () {
        const res = await api.get('/swagger-stats/stats')
            .auth('swagger-stats', 'swagger-stats')
            .query({ fields: 'method' })
            .expect(200);
        res.body.all.requests.should.equal(4);
        res.body.all.success.should.equal(1);
        res.body.all.client_error.should.equal(1);
        res.body.all.server_error.should.equal(2);
        res.body.should.have.property('method');
        const cookie = (res.headers['set-cookie'] || []).find(c => c.startsWith('sws-session-id='));
        expect(cookie).to.be.a('string');
        const sid = cookie.split(';')[0].split('=')[1];
        expect(sid).to.match(UUID_V4);
        expect(swStats.swsAuth.sessionIDs[sid]).to.be.greaterThan(Date.now());
    });

    it('should return stats using the session cookie', async function () {
        const res = await api.get('/swagger-stats/stats').expect(200);
        res.body.all.requests.should.equal(4);
    });

    it('should return 501 for /metrics', async function () {
        const res = await api.get('/swagger-stats/metrics')
            .auth('swagger-stats', 'swagger-stats')
            .expect(501)
            .expect('Content-Type', /plain/);
        res.text.should.equal(swsUtil.swsPromNotAvailableMsg);
    });

    it('should return 403 for /metrics without credentials', async function () {
        await supertest(app).get('/swagger-stats/metrics').expect(403);
    });

    it('getPromStats should resolve to empty string', async function () {
        const result = await swStats.getPromStats();
        expect(result).to.equal('');
    });

    it('getPromClient should return null', function () {
        expect(swStats.getPromClient()).to.equal(null);
    });

    it('getCoreStats should return statistics', function () {
        const stats = swStats.getCoreStats();
        stats.all.requests.should.equal(4);
    });
});
