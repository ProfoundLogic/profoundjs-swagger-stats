'use strict';
// PJS: unit tests for query string parsing (url.parse replacement) and session IDs (uuid replacement)

const chai = require('chai');
chai.should();
const expect = chai.expect;
const url = require('url');
const qs = require('qs');

const swsUtil = require('../lib/swsUtil');
const swsAuth = require('../lib/swsAuth');

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('swsUtil.swsParseQuery', function () {

    const cases = [
        '/',
        '/swagger-stats/stats',
        '/swagger-stats/stats?',
        '/swagger-stats/stats?fields=method',
        '/swagger-stats/stats?fields=apiop&path=/v2/pets/{id}&method=GET',
        '/swagger-stats/stats?fields=apiop,method&fields=errors',
        '/swagger-stats/stats?fields[]=a&fields[]=b',
        '/a?b=x%20y&c=1+2',
        '/a?b=x y',
        "/a?b='quoted'&c=\"dq\"",
        '/a?b=1?c=2',
        '/a?b=1#hash',
        '/a#hash?b=1',
        '/a?b=%E2%9C%93',
        '/a?&&b=&c',
        '/a?b=%zz',
        '//double/slash?b=1',
        'http://localhost:3040/swagger-stats/stats?fields=method'
    ];

    for (const reqUrl of cases) {
        it(`should parse ${reqUrl} like qs.parse(url.parse(url).query)`, function () {
            // url.parse emits DEP0169 once per process, harmless in tests
            const expected = qs.parse(url.parse(reqUrl).query);
            expect(swsUtil.swsParseQuery(reqUrl)).to.deep.equal(expected);
        });
    }

    it('should return empty object for non-string', function () {
        expect(swsUtil.swsParseQuery(undefined)).to.deep.equal({});
        expect(swsUtil.swsParseQuery(null)).to.deep.equal({});
    });
});

describe('swsAuth session IDs', function () {

    after(function () {
        if (swsAuth.expireIntervalId) {
            clearInterval(swsAuth.expireIntervalId);
            swsAuth.expireIntervalId = null;
        }
        swsAuth.sessionIDs = {};
    });

    it('storeSessionID() should create and return a v4 UUID', function () {
        const sid = swsAuth.storeSessionID();
        expect(sid).to.match(UUID_V4);
        expect(swsAuth.sessionIDs[sid]).to.be.greaterThan(Date.now());
    });

    it('storeSessionID(sid) should renew and return the same sid', function () {
        const sid = swsAuth.storeSessionID();
        swsAuth.sessionIDs[sid] = Date.now() + 1000;
        const before = swsAuth.sessionIDs[sid];
        const renewed = swsAuth.storeSessionID(sid);
        expect(renewed).to.equal(sid);
        expect(swsAuth.sessionIDs[sid]).to.be.at.least(before);
    });

    it('storeSessionID() should create unique ids', function () {
        const ids = new Set();
        for (let i = 0; i < 100; i++) {
            ids.add(swsAuth.storeSessionID());
        }
        expect(ids.size).to.equal(100);
    });
});
