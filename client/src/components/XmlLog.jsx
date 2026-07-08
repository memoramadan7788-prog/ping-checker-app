import React from 'react';

// Displays a single raw XML frame in a wire-trace style panel. Used for
// both the outgoing request and incoming response so the actual XML on
// the wire is always visible — this is the point of the assignment, so
// the UI treats it as content worth showing, not an implementation detail
// to hide.
function XmlFrame({ direction, xml, placeholder }) {
  return (
    <div className="xml-frame">
      <div className="xml-frame__label">
        <span className={`xml-frame__arrow xml-frame__arrow--${direction}`}>
          {direction === 'out' ? '\u2192' : '\u2190'}
        </span>
        {direction === 'out' ? 'REQUEST' : 'RESPONSE'}
      </div>
      <pre className="xml-frame__body">
        {xml || <span className="xml-frame__placeholder">{placeholder}</span>}
      </pre>
    </div>
  );
}

export default function XmlLog({ requestXml, responseXml }) {
  return (
    <div className="xml-log">
      <XmlFrame direction="out" xml={requestXml} placeholder="awaiting request…" />
      <XmlFrame direction="in" xml={responseXml} placeholder="awaiting response…" />
    </div>
  );
}
