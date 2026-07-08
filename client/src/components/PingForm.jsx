import React, { useState } from 'react';
import { checkHost } from '../api/pingApi';
import XmlLog from './XmlLog';

const STATUS = {
  IDLE: 'idle',
  LOADING: 'loading',
  UP: 'up',
  DOWN: 'down',
  ERROR: 'error',
};

export default function PingForm() {
  const [host, setHost] = useState('');
  const [status, setStatus] = useState(STATUS.IDLE);
  const [message, setMessage] = useState('');
  const [requestXml, setRequestXml] = useState('');
  const [responseXml, setResponseXml] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();

    const trimmedHost = host.trim();
    if (!trimmedHost) {
      setStatus(STATUS.ERROR);
      setMessage('Enter a hostname or IP address first.');
      return;
    }

    setStatus(STATUS.LOADING);
    setMessage('');
    setRequestXml('');
    setResponseXml('');

    try {
      const result = await checkHost(trimmedHost);
      setRequestXml(result.requestXml);
      setResponseXml(result.responseXml);

      if (!result.ok) {
        // Server rejected the request (e.g. validation failure) — this is
        // a client-facing ERROR state, distinct from a successful check
        // that simply found the host unreachable.
        setStatus(STATUS.ERROR);
        setMessage(result.message);
        return;
      }

      setStatus(result.reachable ? STATUS.UP : STATUS.DOWN);
      setMessage(result.message);
    } catch (err) {
      // Network-level failure (server unreachable, connection refused,
      // etc.) — never display err.message directly, since in the browser
      // that can vary by environment and isn't meant for end users; show
      // a fixed, plain description instead.
      setStatus(STATUS.ERROR);
      setMessage('Could not reach the server. Check your connection and try again.');
    }
  }

  const isLoading = status === STATUS.LOADING;

  return (
    <div className="page">
      <div className="scanline" aria-hidden="true" />

      <header className="header">
        <div className="eyebrow">ICMP OVER XML</div>
        <h1 className="title">
          ping<span className="title__accent">://</span>
        </h1>
        <p className="subtitle">
          Send a host reachability check. The request and reply travel as XML, end to end.
        </p>
      </header>

      <form className="panel" onSubmit={handleSubmit}>
        <label className="field">
          <span className="field__label">host</span>
          <input
            className="field__input"
            type="text"
            inputMode="text"
            autoComplete="off"
            spellCheck="false"
            placeholder="e.g. 192.168.1.1 or example.com"
            value={host}
            onChange={(e) => setHost(e.target.value)}
            disabled={isLoading}
          />
        </label>

        <button className="check-button" type="submit" disabled={isLoading}>
          {isLoading ? (
            <>
              <span className="pulse" aria-hidden="true" />
              Checking…
            </>
          ) : (
            'Check'
          )}
        </button>
      </form>

      <div
        className={`status status--${status}`}
        role="status"
        aria-live="polite"
      >
        <span className="status__dot" aria-hidden="true" />
        <span className="status__text">
          {status === STATUS.IDLE && 'Waiting for a host to check.'}
          {status === STATUS.LOADING && 'Sending echo request…'}
          {status === STATUS.UP && message}
          {status === STATUS.DOWN && message}
          {status === STATUS.ERROR && message}
        </span>
      </div>

      <section className="wire" aria-label="Raw XML exchanged with the server">
        <h2 className="wire__heading">Wire trace</h2>
        <XmlLog requestXml={requestXml} responseXml={responseXml} />
      </section>
    </div>
  );
}
