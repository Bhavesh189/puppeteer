/**
 * @license
 * Copyright 2026 Google Inc.
 * SPDX-License-Identifier: Apache-2.0
 */
import {describe, it} from 'node:test';

import expect from 'expect';
import type * as Bidi from 'webdriver-bidi-protocol';

import {EventEmitter} from '../../common/EventEmitter.js';

import {BrowsingContext} from './BrowsingContext.js';
import type {UserContext} from './UserContext.js';

const CONTEXT_ID = 'context';

function createBrowsingContext() {
  const session = new EventEmitter<Record<string, any>>();
  const userContext = Object.assign(new EventEmitter(), {
    browser: {session},
  }) as unknown as UserContext;
  const browsingContext = BrowsingContext.from(
    userContext,
    undefined,
    CONTEXT_ID,
    'about:blank',
    null,
    'window',
  );
  return {browsingContext, session};
}

function requestEvent(
  navigation: string,
): Bidi.Network.BeforeRequestSentParameters {
  return {
    context: CONTEXT_ID,
    isBlocked: false,
    navigation,
    redirectCount: 0,
    request: {
      request: `request-${navigation}`,
      url: 'http://localhost/',
      method: 'GET',
      headers: [],
      cookies: [],
      headersSize: 0,
      bodySize: 0,
      destination: 'document',
      initiatorType: null,
      timings: {} as Bidi.Network.FetchTimingInfo,
    },
    timestamp: 0,
  };
}

describe('BrowsingContext navigation requests', () => {
  it('evicts completed requests before in-flight unclaimed requests', () => {
    const {browsingContext, session} = createBrowsingContext();

    for (let i = 1; i <= 20; i++) {
      session.emit('network.beforeRequestSent', requestEvent(`nav-${i}`));
    }
    // Complete nav-2 so it is disposed while nav-1 is still in flight.
    session.emit('network.fetchError', {
      ...requestEvent('nav-2'),
      errorText: 'failed',
    });
    session.emit('network.beforeRequestSent', requestEvent('nav-21'));

    expect(browsingContext.getNavigationRequest('nav-1')).toBeDefined();
    expect(browsingContext.getNavigationRequest('nav-2')).toBeUndefined();
    expect(browsingContext.getNavigationRequest('nav-21')).toBeDefined();
  });

  it('bounds unclaimed navigation requests to the most recent 20', () => {
    const {browsingContext, session} = createBrowsingContext();

    for (let i = 1; i <= 25; i++) {
      session.emit('network.beforeRequestSent', requestEvent(`nav-${i}`));
    }

    expect(browsingContext.getNavigationRequest('nav-5')).toBeUndefined();
    expect(browsingContext.getNavigationRequest('nav-6')).toBeDefined();
    expect(browsingContext.getNavigationRequest('nav-25')).toBeDefined();
  });
});
