use sha2::{Digest, Sha256, Sha512};
use wasm_bindgen::prelude::*;
const E: u128 = 1u128 << 52;

fn crash_cents(hash: &[u8], studio: bool) -> u128 {
    let mut h = 0u128;
    for b in hash.iter().take(7) { h = (h << 8) | *b as u128; }
    h >>= 4;
    let result = (if studio { 96 } else { 97 }) * E / (E - h);
    result.max(100)
}
#[wasm_bindgen]
pub fn crash(server: &str, c1: &str, c2: &str, c3: &str, studio: bool) -> f64 {
    let input = if studio { format!("{c1}{c2}{c3}{server}") } else { format!("{server}{c1}{c2}{c3}") };
    crash_cents(&Sha512::digest(input.as_bytes()),studio) as f64 / 100.0
}
#[wasm_bindgen]
pub fn commitment(server: &str) -> String { format!("{:x}",Sha256::digest(server.as_bytes())) }
#[wasm_bindgen]
pub fn verify(server: &str, c1: &str, c2: &str, c3: &str, expected_commitment: &str, claimed: f64, studio: bool) -> bool {
    if !claimed.is_finite() || claimed < 1.0 {return false;}
    commitment(server) == expected_commitment.to_lowercase() && (crash(server,c1,c2,c3,studio)*100.0).round() == (claimed*100.0).round()
}
/// Bounded integer/timestamp hypothesis search. No claim to invert strong seeds,
/// recover arbitrary Math.random state, or predict from past crash statistics.
/// Each Web Worker receives a disjoint [start,end) shard. Maximum 1M candidates.
#[wasm_bindgen]
pub fn recover_integer_seed(expected: &str, start: u32, end: u32) -> Result<String, JsError> {
    if end < start || end - start > 1_000_000 || expected.len()!=64 || !expected.bytes().all(|b|b.is_ascii_hexdigit()) {
        return Err(JsError::new("Invalid or unbounded search"));
    }
    let target=expected.to_lowercase();
    for candidate in start..end {let seed=candidate.to_string();if commitment(&seed)==target{return Ok(seed);}}
    Ok(String::new())
}
#[cfg(test)]
mod tests {
 use super::*;
 #[test] fn published_prefix(){let hash=[0xf0,0xfb,0xff,0xc7,0x99,0x44,0xc0];assert_eq!(crash_cents(&hash,false),1653);}
 #[test] fn floor(){assert_eq!(crash_cents(&[0u8;64],false),100);assert_eq!(crash_cents(&[0u8;64],true),100);}
 #[test] fn maximum(){assert_eq!(crash_cents(&[255u8;64],false),97*E);}
 #[test] fn sha256_vector(){assert_eq!(commitment("abc"),"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");}
 #[test] fn concatenation(){assert_eq!(crash("a","b","c","",false),crash("abc","","","",false));}
 #[test] fn bounded_recovery(){assert_eq!(recover_integer_seed(&commitment("42"),0,100).unwrap(),"42");}
}
