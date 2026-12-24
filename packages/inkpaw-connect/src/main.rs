//! Standalone, bundled helper. Never start InkPaw or modify configuration from a hook.
#![cfg_attr(windows, windows_subsystem = "windows")]
use inkpaw_connect::{manage_request, paths, relay};
use std::{
    env,
    io::{self, Read, Write},
};

fn handle() -> Option<serde_json::Value> {
    let mut args = env::args().skip(1);
    let verb = args.next()?;
    let (_, dir) = paths()?;
    if verb == "--inkpaw-event" {
        let id = args.next()?;
        let event = args.next()?;
        if args.next().is_none() {
            let _ = relay::run(&dir, &id, &event, io::stdin().lock());
        }
        // No decision, instruction, message or replacement is ever returned to the tool.
        if id == "gemini" {
            let _ = io::stdout().write_all(b"{}\n");
        }
        return None;
    }
    if verb != "--manage" || args.next().is_some() {
        return None;
    }
    let exe = env::current_exe().ok()?;
    let mut raw = Vec::new();
    io::stdin().take(4097).read_to_end(&mut raw).ok()?;
    if raw.len() > 4096 {
        return None;
    }
    let request = serde_json::from_slice(&raw).ok()?;
    Some(manage_request(&exe, request))
}

fn main() {
    if let Some(reply) = handle() {
        let _ = serde_json::to_writer(io::stdout(), &reply);
    }
}
