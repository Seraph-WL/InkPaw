use serde_json::{json, Value};
use std::io;
use std::net::{Ipv4Addr, SocketAddr, SocketAddrV4, UdpSocket};
use std::time::{Duration, Instant};

pub struct Room {
    pub id: String,
    socket: UdpSocket,
    last_pulse: Instant,
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_fixed_size_datagrams_cross_between_sockets() {
        let (a, first) = Room::open("host").unwrap();
        let (mut b, second) = Room::open("guest").unwrap();
        let destination = second["port"].as_u64().unwrap() as u16;
        a.send(&json!({"ip":"127.0.0.1","port":destination,"bytes":[1,2]}));
        assert!(b.poll().is_none());
        let payload: Vec<u8> = (0..34).collect();
        a.send(&json!({"ip":"127.0.0.1","port":destination,"bytes":payload}));
        let received = (0..100).find_map(|_| {
            std::thread::sleep(Duration::from_millis(2));
            b.poll()
        }).unwrap();
        assert_eq!(received, json!({"id":"guest","type":"packet","ip":"127.0.0.1","port":first["port"],"bytes":payload}));
        drop(b);
        assert!(UdpSocket::bind((Ipv4Addr::LOCALHOST, destination)).is_ok());
    }
}
impl Room {
    pub fn open(id: &str) -> io::Result<(Self, Value)> {
        let socket = UdpSocket::bind((Ipv4Addr::UNSPECIFIED, 0))?;
        socket.set_nonblocking(true)?;
        // UDP connect selects an interface from the routing table without sending any datagram.
        let ip = UdpSocket::bind((Ipv4Addr::UNSPECIFIED, 0))
            .ok()
            .and_then(|route| {
                route.connect((Ipv4Addr::new(192, 0, 2, 1), 9)).ok()?;
                Some(route.local_addr().ok()?.ip().to_string())
            })
            .unwrap_or_else(|| "127.0.0.1".into());
        let event = json!({"id":id,"type":"open","ip":ip,"port":socket.local_addr()?.port()});
        Ok((
            Self {
                id: id.to_owned(),
                socket,
                last_pulse: Instant::now(),
            },
            event,
        ))
    }
    pub fn send(&self, msg: &Value) {
        let Some(port) = msg["port"]
            .as_u64()
            .and_then(|p| u16::try_from(p).ok())
            .filter(|p| *p > 0)
        else {
            return;
        };
        let Some(ip) = msg["ip"].as_str().and_then(|p| p.parse::<Ipv4Addr>().ok()) else {
            return;
        };
        if !(1..224).contains(&ip.octets()[0]) {
            return;
        }
        let Some(values) = msg["bytes"].as_array().filter(|v| v.len() == 34) else {
            return;
        };
        let mut bytes = [0; 34];
        for (out, value) in bytes.iter_mut().zip(values) {
            let Some(b) = value.as_u64().and_then(|b| u8::try_from(b).ok()) else {
                return;
            };
            *out = b;
        }
        let _ = self.socket.send_to(&bytes, SocketAddrV4::new(ip, port));
    }
    pub fn poll(&mut self) -> Option<Value> {
        if self.last_pulse.elapsed() >= Duration::from_secs(2) {
            self.last_pulse = Instant::now();
            return Some(json!({"id":self.id,"type":"pulse"}));
        }
        let mut bytes = [0; 35];
        let (34, SocketAddr::V4(from)) = self.socket.recv_from(&mut bytes).ok()? else {
            return None;
        };
        Some(
            json!({"id":self.id,"type":"packet","ip":from.ip().to_string(),"port":from.port(),"bytes":&bytes[..34]}),
        )
    }
}
