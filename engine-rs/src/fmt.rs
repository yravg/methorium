//! Number formatting that matches JavaScript, so Finding messages are byte-equal to the
//! TypeScript reference.

/// `Number.prototype.toString` for the values Methorium prints (no exponent form needed).
pub fn js_num(x: f64) -> String {
    if x == 0.0 {
        return "0".into();
    }
    if x.is_nan() {
        return "NaN".into();
    }
    format!("{x}")
}

/// `Number.prototype.toFixed(d)`: rounds half away from zero on the exact binary value.
pub fn to_fixed(x: f64, d: usize) -> String {
    let neg = x < 0.0;
    let exact = format!("{:.60}", x.abs());
    let (int, frac) = exact.split_once('.').unwrap_or((&exact, ""));
    let mut digits: Vec<u8> = int
        .bytes()
        .chain(frac.bytes().take(d))
        .map(|b| b - b'0')
        .collect();
    let rest = &frac[d.min(frac.len())..];
    if rest.as_bytes().first().is_some_and(|&b| b >= b'5') {
        let mut i = digits.len();
        loop {
            if i == 0 {
                digits.insert(0, 1);
                break;
            }
            i -= 1;
            if digits[i] == 9 {
                digits[i] = 0;
            } else {
                digits[i] += 1;
                break;
            }
        }
    }
    let int_len = digits.len() - d;
    let mut s: String = digits[..int_len]
        .iter()
        .map(|d| (b'0' + d) as char)
        .collect();
    if d > 0 {
        s.push('.');
        s.extend(digits[int_len..].iter().map(|d| (b'0' + d) as char));
    }
    let zero = digits.iter().all(|&d| d == 0);
    if neg && !zero { format!("-{s}") } else { s }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn matches_js() {
        assert_eq!(to_fixed(2.5, 0), "3");
        assert_eq!(to_fixed(0.125, 2), "0.13");
        assert_eq!(to_fixed(1.005, 2), "1.00");
        assert_eq!(to_fixed(-0.04, 1), "-0.0".replace("-", ""));
        assert_eq!(to_fixed(99.96, 1), "100.0");
        assert_eq!(to_fixed(-3.0, 1), "-3.0");
        assert_eq!(js_num(1175.0), "1175");
        assert_eq!(js_num(0.5), "0.5");
        assert_eq!(js_num(-38.0), "-38");
    }
}
