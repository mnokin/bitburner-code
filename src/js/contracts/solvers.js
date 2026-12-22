/** @param {string} type @param {any} data */
export function solveContract(type, data) {
  const solver = SOLVERS[type];
  if (!solver) return null;
  try {
    return solver(data);
  } catch (e) {
    return null;
  }
}

const SOLVERS = {
  "Find Largest Prime Factor": (data) => {
    let fac = 2, n = data;
    while (n > (fac - 1) * (fac - 1)) {
      while (n % fac === 0) n = Math.round(n / fac);
      ++fac;
    }
    return n === 1 ? fac - 1 : n;
  },

  "Total Number of Primes": ([low, high]) => {
    const start = Math.max(2, low);
    if (start > high) return 0;

    const limit = Math.floor(Math.sqrt(high));
    const baseComposite = new Uint8Array(limit + 1);
    const basePrimes = [];
    for (let n = 2; n <= limit; n++) {
      if (baseComposite[n]) continue;
      basePrimes.push(n);
      for (let multiple = n * n; multiple <= limit; multiple += n) {
        baseComposite[multiple] = 1;
      }
    }

    const composite = new Uint8Array(high - start + 1);
    for (const prime of basePrimes) {
      const firstMultiple = Math.max(prime * prime, Math.ceil(start / prime) * prime);
      for (let multiple = firstMultiple; multiple <= high; multiple += prime) {
        composite[multiple - start] = 1;
      }
    }

    let count = 0;
    for (const isComposite of composite) {
      if (!isComposite) count++;
    }
    return count;
  },

  "Subarray with Maximum Sum": (data) => {
    const nums = data.slice();
    for (let i = 1; i < nums.length; i++) {
      nums[i] = Math.max(nums[i], nums[i] + nums[i - 1]);
    }
    return Math.max(...nums);
  },

  "Largest Rectangle in a Matrix": (data) => {
    if (!Array.isArray(data) || data.length === 0 || !Array.isArray(data[0]) || data[0].length === 0) {
      return [[0, 0], [0, 0]];
    }
    
    const rows = data.length;
    const cols = data[0].length;
    let largest = 0;
    let best = [[0, 0], [0, 0]];

    for (let top = 0; top < rows; top++) {
      for (let bottom = top; bottom < rows; bottom++) {
        let width = 0;
        for (let right = 0; right <= cols; right++) {
          let isFullColumn = true;
          if (right < cols) {
            for (let row = top; row <= bottom; row++) {
              if (data[row][right] !== 0) {
                isFullColumn = false;
                break;
              }
            }
          } else {
            isFullColumn = false;
          }

          if (isFullColumn) {
            width++;
          } else {
            if (width > 0) {
              const area = width * (bottom - top + 1);
              if (area > largest) {
                largest = area;
                best = [[top, right - width], [bottom, right - 1]];
              }
            }
            width = 0;
          }
        }
      }
    }

    return largest > 0 ? best : [[0, 0], [0, 0]];
  },

  "Total Ways to Sum": (data) => {
    const ways = new Array(data + 1).fill(0);
    ways[0] = 1;
    for (let i = 1; i < data; ++i) {
      for (let j = i; j <= data; ++j) ways[j] += ways[j - i];
    }
    return ways[data];
  },

  "Total Ways to Sum II": (data) => {
    const [n, s] = data;
    const ways = new Array(n + 1).fill(0);
    ways[0] = 1;
    for (let i = 0; i < s.length; i++) {
      for (let j = s[i]; j <= n; j++) ways[j] += ways[j - s[i]];
    }
    return ways[n];
  },

  "Spiralize Matrix": (data) => {
    const spiral = [];
    const m = data.length, n = data[0].length;
    let u = 0, d = m - 1, l = 0, r = n - 1;
    while (u <= d && l <= r) {
      for (let col = l; col <= r; col++) spiral.push(data[u][col]);
      if (++u > d) break;
      for (let row = u; row <= d; row++) spiral.push(data[row][r]);
      if (--r < l) break;
      for (let col = r; col >= l; col--) spiral.push(data[d][col]);
      if (--d < u) break;
      for (let row = d; row >= u; row--) spiral.push(data[row][l]);
      if (++l > r) break;
    }
    return spiral;
  },

  "Array Jumping Game": (data) => {
    let reach = 0;
    for (let i = 0; i < data.length && i <= reach; ++i) {
      reach = Math.max(i + data[i], reach);
    }
    return reach >= data.length - 1 ? 1 : 0;
  },

  "Array Jumping Game II": (data) => {
    if (data[0] === 0 && data.length > 1) return 0;
    let reach = 0, jumps = 0, lastJump = -1;
    while (reach < data.length - 1) {
      let jumpedFrom = -1;
      for (let i = reach; i > lastJump; i--) {
        if (i + data[i] > reach) {
          reach = i + data[i];
          jumpedFrom = i;
        }
      }
      if (jumpedFrom === -1) return 0;
      lastJump = jumpedFrom;
      jumps++;
    }
    return jumps;
  },

  "Merge Overlapping Intervals": (data) => {
    const intervals = data.slice().sort((a, b) => a[0] - b[0]);
    const result = [];
    let [start, end] = intervals[0];
    for (const [s, e] of intervals) {
      if (s <= end) end = Math.max(end, e);
      else {
        result.push([start, end]);
        [start, end] = [s, e];
      }
    }
    result.push([start, end]);
    return result;
  },

  "Generate IP Addresses": (data) => {
    const ret = [];
    for (let a = 1; a <= 3; ++a)
      for (let b = 1; b <= 3; ++b)
        for (let c = 1; c <= 3; ++c)
          for (let d = 1; d <= 3; ++d) {
            if (a + b + c + d === data.length) {
              const A = parseInt(data.substring(0, a), 10);
              const B = parseInt(data.substring(a, a + b), 10);
              const C = parseInt(data.substring(a + b, a + b + c), 10);
              const D = parseInt(data.substring(a + b + c), 10);
              if (A <= 255 && B <= 255 && C <= 255 && D <= 255) {
                const ip = `${A}.${B}.${C}.${D}`;
                if (ip.length === data.length + 3) ret.push(ip);
              }
            }
          }
    return ret;
  },

  "Algorithmic Stock Trader I": (data) => {
    let maxCur = 0, maxSoFar = 0;
    for (let i = 1; i < data.length; ++i) {
      maxCur = Math.max(0, maxCur + data[i] - data[i - 1]);
      maxSoFar = Math.max(maxCur, maxSoFar);
    }
    return maxSoFar;
  },

  "Algorithmic Stock Trader II": (data) => {
    let profit = 0;
    for (let p = 1; p < data.length; ++p) profit += Math.max(data[p] - data[p - 1], 0);
    return profit;
  },

  "Algorithmic Stock Trader III": (data) => {
    let hold1 = -Infinity, hold2 = -Infinity, rel1 = 0, rel2 = 0;
    for (const price of data) {
      rel2 = Math.max(rel2, hold2 + price);
      hold2 = Math.max(hold2, rel1 - price);
      rel1 = Math.max(rel1, hold1 + price);
      hold1 = Math.max(hold1, -price);
    }
    return rel2;
  },

  "Algorithmic Stock Trader IV": (data) => {
    const [k, prices] = data;
    if (prices.length < 2) return 0;
    if (k > prices.length / 2) {
      let res = 0;
      for (let i = 1; i < prices.length; ++i) res += Math.max(prices[i] - prices[i - 1], 0);
      return res;
    }
    const hold = new Array(k + 1).fill(-Infinity);
    const rel = new Array(k + 1).fill(0);
    for (const price of prices) {
      for (let i = k; i > 0; --i) {
        rel[i] = Math.max(rel[i], hold[i] + price);
        hold[i] = Math.max(hold[i], rel[i - 1] - price);
      }
    }
    return rel[k];
  },

  "Minimum Path Sum in a Triangle": (data) => {
    const dp = data[data.length - 1].slice();
    for (let i = data.length - 2; i >= 0; --i) {
      for (let j = 0; j < data[i].length; ++j) {
        dp[j] = Math.min(dp[j], dp[j + 1]) + data[i][j];
      }
    }
    return dp[0];
  },

  "Unique Paths in a Grid I": (data) => {
    const [n, m] = data;
    const dp = new Array(m).fill(1);
    for (let i = 1; i < n; i++) {
      for (let j = 1; j < m; j++) dp[j] += dp[j - 1];
    }
    return dp[m - 1];
  },

  "Unique Paths in a Grid II": (data) => {
    const n = data.length, m = data[0].length;
    const dp = new Array(m).fill(0);
    dp[0] = 1;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < m; j++) {
        if (data[i][j] === 1) dp[j] = 0;
        else if (j > 0) dp[j] += dp[j - 1];
      }
    }
    return dp[m - 1];
  },

  "Shortest Path in a Grid": (data) => {
    const rows = data.length, cols = data[0].length;
    /** @type {[number, number, string][]} */
    const queue = [[0, 0, ""]];
    const visited = Array.from({ length: rows }, () => new Array(cols).fill(false));
    visited[0][0] = true;
    /** @type {[number, number, string][]} */
    const dirs = [[-1, 0, "U"], [1, 0, "D"], [0, -1, "L"], [0, 1, "R"]];

    while (queue.length > 0) {
      const current = queue.shift();
      if (current === undefined) continue;
      const [r, c, path] = current;
      if (r === rows - 1 && c === cols - 1) return path;
      for (const [dr, dc, move] of dirs) {
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && data[nr][nc] === 0 && !visited[nr][nc]) {
          visited[nr][nc] = true;
          queue.push([nr, nc, path + move]);
        }
      }
    }
    return "";
  },

  "Sanitize Parentheses in Expression": (data) => {
    let left = 0, right = 0;
    for (const ch of data) {
      if (ch === "(") left++;
      else if (ch === ")") {
        if (left > 0) left--;
        else right++;
      }
    }
    const res = new Set();
    function dfs(idx, lCount, rCount, lRem, rRem, path) {
      if (idx === data.length) {
        if (lRem === 0 && rRem === 0) res.add(path);
        return;
      }
      const ch = data[idx];
      if (ch === "(" && lRem > 0) dfs(idx + 1, lCount, rCount, lRem - 1, rRem, path);
      if (ch === ")" && rRem > 0) dfs(idx + 1, lCount, rCount, lRem, rRem - 1, path);
      if (ch !== "(" && ch !== ")") dfs(idx + 1, lCount, rCount, lRem, rRem, path + ch);
      else if (ch === "(") dfs(idx + 1, lCount + 1, rCount, lRem, rRem, path + ch);
      else if (rCount < lCount) dfs(idx + 1, lCount, rCount + 1, lRem, rRem, path + ch);
    }
    dfs(0, 0, 0, left, right, "");
    return Array.from(res);
  },

  "Find All Valid Math Expressions": (data) => {
    const [num, target] = data;
    const res = [];
    function helper(path, pos, evalVal, multed) {
      if (pos === num.length) {
        if (target === evalVal) res.push(path);
        return;
      }
      for (let i = pos; i < num.length; i++) {
        if (i !== pos && num[pos] === "0") break;
        const cur = parseInt(num.substring(pos, i + 1));
        if (pos === 0) helper(path + cur, i + 1, cur, cur);
        else {
          helper(path + "+" + cur, i + 1, evalVal + cur, cur);
          helper(path + "-" + cur, i + 1, evalVal - cur, -cur);
          helper(path + "*" + cur, i + 1, evalVal - multed + multed * cur, multed * cur);
        }
      }
    }
    helper("", 0, 0, 0);
    return res;
  },

  "Proper 2-Coloring of a Graph": (data) => {
    const [n, edges] = data;
    /** @type {number[][]} */
    const adj = Array.from({ length: n }, () => []);
    for (const [u, v] of edges) {
      adj[u].push(v);
      adj[v].push(u);
    }
    const colors = new Array(n).fill(-1);
    for (let i = 0; i < n; i++) {
      if (colors[i] !== -1) continue;
      colors[i] = 0;
      const queue = [i];
      while (queue.length > 0) {
        const u = queue.shift();
        if (u === undefined) continue;
        for (const v of adj[u]) {
          if (colors[v] === -1) {
            colors[v] = 1 - colors[u];
            queue.push(v);
          } else if (colors[v] === colors[u]) return [];
        }
      }
    }
    return colors;
  },

  "Compression I: RLE Compression": (data) => {
    let res = "", count = 1;
    for (let i = 0; i < data.length; i++) {
      if (data[i] === data[i + 1] && count < 9) count++;
      else {
        res += count + data[i];
        count = 1;
      }
    }
    return res;
  },

  "Compression II: LZ Decompression": (data) => {
    let plain = "", i = 0, type1 = true;
    while (i < data.length) {
      const len = parseInt(data[i++], 10);
      if (len > 0) {
        if (type1) {
          plain += data.substring(i, i + len);
          i += len;
        } else {
          const offset = parseInt(data[i++], 10);
          for (let j = 0; j < len; j++) plain += plain[plain.length - offset];
        }
      }
      type1 = !type1;
    }
    return plain;
  },

  "Encryption I: Caesar Cipher": (data) => {
    const [text, shift] = data;
    return [...text].map(c => {
      if (c === " ") return " ";
      const code = c.charCodeAt(0) - 65;
      return String.fromCharCode(((code - shift + 26) % 26) + 65);
    }).join("");
  },

  "Encryption II: Vigenère Cipher": (data) => {
    const [text, key] = data;
    return [...text].map((c, i) => {
      const p = c.charCodeAt(0) - 65;
      const k = key.charCodeAt(i % key.length) - 65;
      return String.fromCharCode(((p + k) % 26) + 65);
    }).join("");
  },

  "Square Root": (n) => {
    if (n < 2n) return n;
    let x0 = n / 2n;
    let x1 = (x0 + n / x0) / 2n;
    while (x1 < x0) {
      x0 = x1;
      x1 = (x0 + n / x0) / 2n;
    }
    return (n - x0 * x0) > ((x0 + 1n) * (x0 + 1n) - n) ? x0 + 1n : x0;
  },

  "HammingCodes: Integer to Encoded Binary": (val) => {
    const enc = [0];
    const dataBits = val.toString(2).split("").reverse().map(Number);
    let k = dataBits.length;
    for (let i = 1; k > 0; i++) {
      if ((i & (i - 1)) !== 0) enc[i] = dataBits[--k];
      else enc[i] = 0;
    }
    let parity = 0;
    for (let i = 0; i < enc.length; i++) if (enc[i]) parity ^= i;
    const parityBits = parity.toString(2).split("").reverse().map(Number);
    for (let i = 0; i < parityBits.length; i++) enc[2 ** i] = parityBits[i] ? 1 : 0;
    let ones = 0;
    for (let i = 0; i < enc.length; i++) if (enc[i]) ones++;
    enc[0] = ones % 2 === 0 ? 0 : 1;
    return enc.join("");
  },

  "HammingCodes: Encoded Binary to Integer": (data) => {
    const build = data.split("");
    const testArray = [];
    const sumParity = Math.ceil(Math.log2(data.length));
    const overallParity = build.splice(0, 1).join("");
    testArray.push(overallParity === "1");
    for (let i = 0; i < sumParity; i++) {
      const tempIndex = 2 ** i - 1;
      const tempStep = tempIndex + 1;
      const tempData = [...build];
      const tempArray = [];
      while (tempData[tempIndex] !== undefined) {
        tempArray.push(...tempData.splice(tempIndex, tempStep));
        tempData.splice(0, tempStep);
      }
      const tempParity = tempArray.shift();
      testArray.push(tempParity === (tempArray.filter(e => e === "1").length % 2).toString());
    }
    let fixIndex = 0;
    for (let i = 1; i < sumParity + 1; i++) if (!testArray[i]) fixIndex += 2 ** (i - 1) / 2;
    if (fixIndex > 0 && !testArray[0]) build[fixIndex - 1] = build[fixIndex - 1] === "0" ? "1" : "0";
    for (let i = sumParity - 1; i >= 0; i--) build.splice(2 ** i - 1, 1);
    return parseInt(build.join(""), 2);
  },

  "Compression III: LZ Compression": (plain) => {
    /** @type {(string | null)[][]} */
    let curState = Array.from({ length: 10 }, () => Array(10).fill(null));
    /** @type {(string | null)[][]} */
    let newState = Array.from({ length: 10 }, () => Array(10).fill(null));
    /** @param {(string | null)[][]} state @param {number} i @param {number} j @param {string} str */
    function set(state, i, j, str) {
      const current = state[i][j];
      if (current === null || str.length < current.length) state[i][j] = str;
    }
    curState[0][1] = "";
    for (let i = 1; i < plain.length; ++i) {
      for (const row of newState) row.fill(null);
      const c = plain[i];
      for (let len = 1; len <= 9; ++len) {
        const str = curState[0][len];
        if (str === null) continue;
        if (len < 9) set(newState, 0, len + 1, str);
        else set(newState, 0, 1, str + "9" + plain.substring(i - 9, i) + "0");
        for (let off = 1; off <= Math.min(9, i); ++off) {
          if (plain[i - off] === c) set(newState, off, 1, str + String(len) + plain.substring(i - len, i));
        }
      }
      for (let off = 1; off <= 9; ++off) {
        for (let len = 1; len <= 9; ++len) {
          const str = curState[off][len];
          if (str === null) continue;
          if (plain[i - off] === c) {
            if (len < 9) set(newState, off, len + 1, str);
            else set(newState, off, 1, str + "9" + String(off) + "0");
          }
          set(newState, 0, 1, str + String(len) + String(off));
          for (let newOff = 1; newOff <= Math.min(9, i); ++newOff) {
            if (plain[i - newOff] === c) set(newState, newOff, 1, str + String(len) + String(off) + "0");
          }
        }
      }
      [curState, newState] = [newState, curState];
    }
    /** @type {string | null} */
    let result = null;
    for (let len = 1; len <= 9; ++len) {
      let str = curState[0][len];
      if (str !== null) {
        str += String(len) + plain.substring(plain.length - len, plain.length);
        if (result === null || str.length < result.length) result = str;
      }
    }
    for (let off = 1; off <= 9; ++off) {
      for (let len = 1; len <= 9; ++len) {
        let str = curState[off][len];
        if (str !== null) {
          str += String(len) + String(off);
          if (result === null || str.length < result.length) result = str;
        }
      }
    }
    return result ?? "";
  }
};