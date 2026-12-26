// Only the pinned Pollen Robotics velstand graph is supported. This reader
// extracts ONNX initializers and metadata; it never executes graph operators.
const decoder = new TextDecoder();
const asText = bytes => decoder.decode(bytes);
function check(valid) {
  if (!valid) throw new Error("Invalid MicroDuck policy");
}

// ModelProto, GraphProto, TensorProto and metadata entries in this export
// use unsigned integer and length-delimited fields only.
function fields(bytes) {
  const parts = new Map();
  let cursor = 0;
  function integer() {
    let n = 0;
    for (let k = 0; k < 4; k++) {
      check(cursor < bytes.length);
      const b = bytes[cursor++];
      n += (b & 127) * 2 ** (7 * k);
      if (b < 128) return n;
    }
    throw new Error("Oversized ONNX field");
  }
  while (cursor < bytes.length) {
    const key = integer(), tag = key >>> 3, wire = key & 7;
    check(tag && (wire === 0 || wire === 2));
    let value = integer();
    if (wire === 2) {
      const end = cursor + value;
      check(end <= bytes.length);
      value = bytes.subarray(cursor, end);
      cursor = end;
    }
    if (!parts.has(tag)) parts.set(tag, []);
    parts.get(tag).push(value);
  }
  return parts;
}

function dense(input, weights, bias, output, elu) {
  let k = 0;
  for (let row = 0; row < bias.length; ++row) {
    let sum = bias[row];
    for (let j = 0; j < input.length; ++j) sum += weights[k++] * input[j];
    output[row] = elu && sum < 0 ? Math.expm1(sum) : sum;
  }
}

export function loadPolicy(bytes) {
  check(bytes instanceof Uint8Array && bytes.length === 793705);
  const model = fields(bytes);
  const graph = fields(model.get(7)[0]);
  const ops = graph.get(1).map(node => asText(fields(node).get(4)[0]));
  check(ops.join(",") === "Sub,Div,Gemm,Elu,Gemm,Elu,Gemm,Elu,Gemm");
  const metadata = new Map(model.get(14).map(entry => {
    const f = fields(entry);
    return [asText(f.get(1)[0]), asText(f.get(2)[0])];
  }));
  const jointNames = metadata.get("joint_names").split(",");
  const home = metadata.get("default_joint_pos").split(",").map(Number);
  check(new Set(jointNames).size === 14 && jointNames.length === 14);
  check(home.length === 14 && home.every(Number.isFinite));
  check(metadata.get("action_scale") === "1.0");
  check(metadata.get("observation_names") === "base_ang_vel,projected_gravity,joint_pos,joint_vel,actions,command,head_command,body_command");
  check(metadata.get("command_names") === "twist,head_pose,body_pose");

  const tensors = new Map(graph.get(5).map(entry => {
    const f = fields(entry);
    check(f.get(2)[0] === 1); // TensorProto.FLOAT
    return [asText(f.get(8)[0]), f];
  }));
  function tensor(name, ...dims) {
    const f = tensors.get(name);
    check(f && f.get(1).join(",") === dims.join(","));
    const raw = f.get(9)[0], n = dims.reduce((a, b) => a * b);
    check(raw.byteLength === 4 * n);
    // ONNX serializes little-endian floats without alignment guarantees.
    const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
    const values = new Float32Array(n);
    for (let i = 0; i < n; ++i) values[i] = view.getFloat32(4 * i, true);
    check(values.every(Number.isFinite));
    return values;
  }
  const mean = tensor("obs_normalizer._mean", 1, 61);
  const scale = tensor("onnx::Div_24", 1, 61);
  check(scale.every(x => x > 0));
  const widths = [61, 512, 256, 128, 14];
  const layers = widths.slice(1).map((width, i) => ({
    weights: tensor("mlp." + (2 * i) + ".weight", width, widths[i]),
    bias: tensor("mlp." + (2 * i) + ".bias", width),
    output: new Float32Array(width)
  }));
  const normalized = new Float32Array(61);

  function run(obs) {
    check(obs.length === 61);
    for (let j = 0; j < 61; ++j) {
      normalized[j] = Math.fround(obs[j] - mean[j]) / scale[j];
    }
    let x = normalized;
    for (let i = 0; i < layers.length; ++i) {
      const {weights, bias, output} = layers[i];
      dense(x, weights, bias, output, i + 1 < layers.length);
      x = output;
    }
    check(x.every(Number.isFinite));
    // The caller needs the previous action for both the servo delay and feedback.
    return x.slice();
  }
  return {jointNames, home, run};
}
