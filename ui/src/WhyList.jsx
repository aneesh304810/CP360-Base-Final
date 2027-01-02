import React from "react";

const RED = "#cc3344", AMBER = "#b8800f";

/** Why a date is a warning or an error: one line per cause, and what to do about it. why: the service's [{level, text, todo}]. */
export default function WhyList({ th, why, lead = "Why:", todo = true }) {
  if (!why || !why.length) return null;
  return (
    <div data-why={why.length} style={{ fontSize: 11.5, lineHeight: 1.5, color: th.text, margin: "3px 0 5px" }}>
      {why.map((w, i) => <div key={i} data-why-level={w.level} style={{ borderLeft: `3px solid ${w.level === "red" ? RED : AMBER}`, paddingLeft: 8, marginTop: i ? 4 : 0, overflowWrap: "anywhere" }}>
        {lead && i === 0 ? <b>{lead} </b> : null}<span>{w.text}.</span>{todo && w.todo ? <span style={{ color: th.sub }}> {w.todo}</span> : null}</div>)}
    </div>);
}

/** The reasons of a verdict; a service that does not send them leaves its one-line reason. */
export const whyOf = (v) => (!v || (v.status !== "red" && v.status !== "amber") ? [] : Array.isArray(v.why) && v.why.length ? v.why : v.reason ? [{ level: v.status, text: String(v.reason).replace(/\.$/, ""), todo: "" }] : []);
