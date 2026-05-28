const BLANK_SYMBOL = "\u25a1";
const DEFAULT_TRANSITIONS = `# Formatos válidos:
# q0,y -> q2,#,R
# q0 y q2 # R
# q0,y,q2,#,R

q0,# -> q1,a,R
q0,a -> q0,0,L
q0,0 -> q3,y,R
q0,y -> q2,#,R
q1,# -> q2,0,L
q1,a -> q1,a,R
q1,0 -> q1,a,L
q1,y -> q0,a,L
q2,# -> q0,#,R
q2,a -> q3,0,L
q2,0 -> q3,0,R
q2,y -> q1,0,R
q3,# -> q3,y,R
q3,a -> q3,#,R
q3,0 -> q0,#,L
q3,y -> q3,y,R`;

const form = document.querySelector("#machineForm");
const transitionTableInput = document.querySelector("#transitionTable");
const transitionTableBody = document.querySelector("#transitionTableBody");
const addTransitionRowButton = document.querySelector("#addTransitionRow");
const clearTransitionRowsButton = document.querySelector("#clearTransitionRows");
const loadExampleButton = document.querySelector("#loadExample");
const stepButton = document.querySelector("#stepButton");
const resetButton = document.querySelector("#resetButton");

const resultStrip = document.querySelector("#resultStrip");
const resultText = document.querySelector("#resultText");
const resultBadge = document.querySelector("#resultBadge");
const tapeView = document.querySelector("#tapeView");
const stepsList = document.querySelector("#stepsList");
const explanationText = document.querySelector("#explanationText");
const summaryInput = document.querySelector("#summaryInput");
const summaryState = document.querySelector("#summaryState");
const summaryHead = document.querySelector("#summaryHead");
const summarySteps = document.querySelector("#summarySteps");
const summaryAcceptStates = document.querySelector("#summaryAcceptStates");

let simulator = null;

loadTransitionRowsFromText(DEFAULT_TRANSITIONS);

function splitList(value) {
  return value
    .split(/[;,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function validateListItems(name, items) {
  const invalidItem = items.find((item) => /\s/.test(item));

  if (invalidItem) {
    throw new Error(`${name}: usa comas para separar valores. "${invalidItem}" contiene espacios.`);
  }
}

function createCellInput(value, className, placeholder) {
  const input = document.createElement("input");
  input.type = "text";
  input.value = value || "";
  input.placeholder = placeholder;
  input.className = className;
  input.autocomplete = "off";
  return input;
}

function createMoveSelect(value) {
  const select = document.createElement("select");
  const moves = [
    ["R", "R - derecha"],
    ["L", "L - izquierda"],
    ["S", "S - sin mover"],
    ["N", "N - sin mover"],
  ];

  moves.forEach(([move, label]) => {
    const option = document.createElement("option");
    option.value = move;
    option.textContent = label;
    select.appendChild(option);
  });

  select.value = value || "R";
  return select;
}

function createTransitionRow(transition = {}) {
  const row = document.createElement("tr");
  const fields = [
    createCellInput(transition.currentState, "current-state-input", "q0"),
    createCellInput(transition.readSymbol, "read-symbol-input symbol-input", "y"),
    createCellInput(transition.nextState, "next-state-input", "q1"),
    createCellInput(transition.writeSymbol, "write-symbol-input symbol-input", "#"),
    createMoveSelect(transition.move),
  ];

  fields.forEach((field) => {
    const cell = document.createElement("td");
    cell.appendChild(field);
    row.appendChild(cell);
  });

  const deleteCell = document.createElement("td");
  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.className = "row-delete-button";
  deleteButton.textContent = "×";
  deleteButton.setAttribute("aria-label", "Eliminar transición");
  deleteCell.appendChild(deleteButton);
  row.appendChild(deleteCell);

  transitionTableBody.appendChild(row);
}

function getTransitionRows(strict = true) {
  return [...transitionTableBody.querySelectorAll("tr")].map((row, index) => {
    const currentState = row.querySelector(".current-state-input").value.trim();
    const readSymbol = row.querySelector(".read-symbol-input").value.trim();
    const nextState = row.querySelector(".next-state-input").value.trim();
    const writeSymbol = row.querySelector(".write-symbol-input").value.trim();
    const move = row.querySelector("select").value.trim().toUpperCase();
    const values = [currentState, readSymbol, nextState, writeSymbol, move];
    const isEmpty = values.slice(0, 4).every((value) => value === "");

    if (isEmpty) {
      return null;
    }

    if (values.some((value) => value === "")) {
      if (!strict) {
        return null;
      }

      throw new Error(`La fila ${index + 1} de la tabla de transiciones está incompleta.`);
    }

    return {
      currentState,
      readSymbol,
      nextState,
      writeSymbol,
      move,
    };
  }).filter(Boolean);
}

function transitionToLine(transition) {
  return `${transition.currentState},${transition.readSymbol} -> ${transition.nextState},${transition.writeSymbol},${transition.move}`;
}

function syncTransitionTextFromRows(strict = false) {
  const rows = getTransitionRows(strict);
  transitionTableInput.value = rows.map(transitionToLine).join("\n");
  return transitionTableInput.value;
}

function loadTransitionRowsFromText(text) {
  transitionTableBody.innerHTML = "";

  text.split(/\r?\n/).forEach((line, index) => {
    const transition = parseTransitionLine(line, index + 1);

    if (transition) {
      createTransitionRow(transition);
    }
  });

  if (!transitionTableBody.children.length) {
    createTransitionRow();
  }

  syncTransitionTextFromRows();
}

function parseTransitionLine(line, lineNumber) {
  const cleanLine = line.trim();

  if (!cleanLine || cleanLine.startsWith("#")) {
    return null;
  }

  let parts;

  if (cleanLine.includes("->")) {
    const [left, right] = cleanLine.split("->").map((part) => part.trim());
    const leftParts = left.split(",").map((part) => part.trim());
    const rightParts = right.split(",").map((part) => part.trim());
    parts = [...leftParts, ...rightParts];
  } else if (cleanLine.includes(",")) {
    parts = cleanLine.split(",").map((part) => part.trim());
  } else {
    parts = cleanLine.split(/\s+/).map((part) => part.trim());
  }

  if (parts.length !== 5 || parts.some((part) => part === "")) {
    throw new Error(`La transición de la línea ${lineNumber} no tiene 5 partes.`);
  }

  const [currentState, readSymbol, nextState, writeSymbol, rawMove] = parts;
  const move = rawMove.toUpperCase();

  if (!["R", "L", "S", "N"].includes(move)) {
    throw new Error(`El movimiento "${rawMove}" de la línea ${lineNumber} no es válido.`);
  }

  return {
    currentState,
    readSymbol,
    nextState,
    writeSymbol,
    move,
    label: `δ(${currentState}, ${readSymbol}) = (${nextState}, ${writeSymbol}, ${move})`,
  };
}

function parseTransitions(value) {
  const transitions = new Map();
  const lines = value.split(/\r?\n/);

  lines.forEach((line, index) => {
    const transition = parseTransitionLine(line, index + 1);

    if (!transition) {
      return;
    }

    const key = getTransitionKey(transition.currentState, transition.readSymbol);

    if (transitions.has(key)) {
      throw new Error(`Hay una transición repetida para (${transition.currentState}, ${transition.readSymbol}).`);
    }

    transitions.set(key, transition);
  });

  return transitions;
}

function getTransitionKey(state, symbol) {
  return `${state}|${symbol}`;
}

function formatSet(values) {
  const items = [...values];
  return items.length ? items.join(", ") : "Ninguno";
}

function isAtInputEnd(machine) {
  return machine.head > machine.inputEnd;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function normalizeTape(tape, blankSymbol) {
  const start = tape.findIndex((symbol) => symbol !== blankSymbol);
  const end = tape.length - 1 - [...tape].reverse().findIndex((symbol) => symbol !== blankSymbol);

  if (start === -1) {
    return [blankSymbol];
  }

  return tape.slice(start, end + 1);
}

function makeConfiguration(state, tape, head) {
  const before = tape.slice(0, head).join("");
  const after = tape.slice(head).join("");
  return `${before}${state}${after}`;
}

function createMachine(config) {
  const originalInput = config.inputString;
  const tape = originalInput.length > 0 ? [...originalInput] : [config.blankSymbol];

  return {
    ...config,
    originalInput,
    inputEnd: originalInput.length - 1,
    tape,
    head: 0,
    currentState: config.initialState,
    steps: [],
    status: "running",
    reason: "La simulación está lista para iniciar.",
  };
}

function readConfig() {
  const blankSymbol = document.querySelector("#blankSymbol").value.trim() || BLANK_SYMBOL;
  const inputString = document.querySelector("#inputString").value;
  const acceptStateItems = splitList(document.querySelector("#acceptStates").value);
  const acceptStates = new Set(acceptStateItems);
  const initialState = document.querySelector("#initialState").value.trim();
  const maxSteps = Number(document.querySelector("#maxSteps").value);
  const transitionsText = syncTransitionTextFromRows(true);
  const transitions = parseTransitions(transitionsText);

  if (!initialState) {
    throw new Error("Debes indicar un estado inicial.");
  }

  validateListItems("Estados finales", acceptStateItems);

  if (!acceptStates.size) {
    throw new Error("Debes indicar al menos un estado final o de aceptación.");
  }

  if (!Number.isInteger(maxSteps) || maxSteps < 1) {
    throw new Error("El límite máximo de pasos debe ser un número entero mayor que cero.");
  }

  return {
    initialState,
    acceptStates,
    blankSymbol,
    transitions,
    inputString,
    maxSteps,
  };
}

function executeStep(machine) {
  if (machine.status !== "running") {
    return machine;
  }

  if (machine.steps.length >= machine.maxSteps) {
    machine.status = "limited";
    machine.reason = `Se alcanzó el límite de ${machine.maxSteps} pasos sin llegar a un resultado final.`;
    return machine;
  }

  const readSymbol = machine.tape[machine.head] ?? machine.blankSymbol;
  const key = getTransitionKey(machine.currentState, readSymbol);
  const transition = machine.transitions.get(key);
  const beforeConfiguration = makeConfiguration(machine.currentState, machine.tape, machine.head);

  if (!transition) {
    const isFinalState = machine.acceptStates.has(machine.currentState);
    const isAtEnd = isAtInputEnd(machine);
    machine.status = isFinalState && isAtEnd ? "accepted" : "rejected";
    machine.reason = isFinalState && isAtEnd
      ? `No existe transición para δ(${machine.currentState}, ${readSymbol}), la cabeza ya llegó al final de la cadena y el estado actual "${machine.currentState}" es final. Estados finales configurados: ${formatSet(machine.acceptStates)}.`
      : `No existe transición para δ(${machine.currentState}, ${readSymbol}). Para aceptar, la máquina debe detenerse al final de la cadena estando en un estado final. Estado actual: "${machine.currentState}". Estados finales configurados: ${formatSet(machine.acceptStates)}.`;
    machine.steps.push({
      number: machine.steps.length,
      configuration: beforeConfiguration,
      transition: "Sin transición aplicable",
      head: machine.head,
      state: machine.currentState,
      tape: machine.tape.join(""),
      readSymbol,
    });
    return machine;
  }

  machine.tape[machine.head] = transition.writeSymbol;
  machine.currentState = transition.nextState;

  if (transition.move === "R") {
    machine.head += 1;

    if (machine.head >= machine.tape.length) {
      machine.tape.push(machine.blankSymbol);
    }
  }

  if (transition.move === "L") {
    machine.head -= 1;

    if (machine.head < 0) {
      machine.tape.unshift(machine.blankSymbol);
      machine.inputEnd += 1;
      machine.head = 0;
    }
  }

  const afterConfiguration = makeConfiguration(machine.currentState, machine.tape, machine.head);

  machine.steps.push({
    number: machine.steps.length + 1,
    configuration: afterConfiguration,
    transition: transition.label,
    head: machine.head,
    state: machine.currentState,
    tape: machine.tape.join(""),
    readSymbol,
  });

  return machine;
}

function runToEnd(machine) {
  while (machine.status === "running") {
    executeStep(machine);
  }

  return machine;
}

function renderTape(machine) {
  tapeView.innerHTML = "";

  machine.tape.forEach((symbol, index) => {
    const cell = document.createElement("span");
    cell.className = `tape-cell${index === machine.head ? " active" : ""}`;
    cell.textContent = symbol;
    tapeView.appendChild(cell);
  });
}

function renderSteps(machine) {
  stepsList.innerHTML = "";

  const initialItem = document.createElement("li");
  initialItem.innerHTML = `
    <span class="configuration">${escapeHtml(makeConfiguration(machine.initialState, machine.originalInput ? [...machine.originalInput] : [machine.blankSymbol], 0))}</span>
    <span class="step-meta">
      <span>Configuración inicial de la cinta: <code>${escapeHtml(machine.originalInput || machine.blankSymbol)}</code></span>
      <span>Estado inicial: <code>${escapeHtml(machine.initialState)}</code>, cabezal en posición <code>0</code></span>
    </span>
  `;
  stepsList.appendChild(initialItem);

  machine.steps.forEach((step) => {
    const item = document.createElement("li");
    item.innerHTML = `
      <span class="configuration">${escapeHtml(step.configuration)}</span>
      <span class="step-meta">
        <span>Transición aplicada: <code>${escapeHtml(step.transition)}</code></span>
        <span>Estado actual: <code>${escapeHtml(step.state)}</code>, cabezal en posición <code>${step.head}</code></span>
        <span>Cinta actualizada: <code>${escapeHtml(step.tape)}</code></span>
      </span>
    `;
    stepsList.appendChild(item);
  });
}

function renderResult(machine) {
  const labels = {
    running: ["Simulación en curso", "En curso"],
    accepted: ["Cadena aceptada", "Aceptada"],
    rejected: ["Cadena rechazada", "Rechazada"],
    limited: ["La simulación se detuvo por límite de pasos", "Límite"],
  };

  resultStrip.className = `result-strip ${machine.status}`;
  resultText.textContent = labels[machine.status][0];
  resultBadge.textContent = labels[machine.status][1];
  explanationText.textContent = machine.reason;
}

function render(machine) {
  const visibleTape = normalizeTape(machine.tape, machine.blankSymbol).join("");

  summaryInput.textContent = machine.originalInput || machine.blankSymbol;
  summaryState.textContent = machine.currentState;
  summaryHead.textContent = machine.head;
  summarySteps.textContent = machine.steps.length;
  summaryAcceptStates.textContent = formatSet(machine.acceptStates);

  renderTape(machine);
  renderSteps(machine);
  renderResult(machine);

  if (!visibleTape) {
    summaryInput.textContent = machine.blankSymbol;
  }
}

function showError(error) {
  resultStrip.className = "result-strip rejected";
  resultText.textContent = error.message;
  resultBadge.textContent = "Error";
  explanationText.textContent = "Revisa los datos de entrada y la tabla de transiciones.";
}

function resetSimulation() {
  try {
    simulator = createMachine(readConfig());
    render(simulator);
  } catch (error) {
    showError(error);
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();

  try {
    simulator = createMachine(readConfig());
    runToEnd(simulator);
    render(simulator);
  } catch (error) {
    showError(error);
  }
});

stepButton.addEventListener("click", () => {
  try {
    if (!simulator || simulator.status !== "running") {
      simulator = createMachine(readConfig());
    }

    executeStep(simulator);
    render(simulator);
  } catch (error) {
    showError(error);
  }
});

resetButton.addEventListener("click", resetSimulation);

addTransitionRowButton.addEventListener("click", () => {
  createTransitionRow();
  syncTransitionTextFromRows();
});

clearTransitionRowsButton.addEventListener("click", () => {
  transitionTableBody.innerHTML = "";
  createTransitionRow();
  syncTransitionTextFromRows();
  resetSimulation();
});

transitionTableBody.addEventListener("input", () => {
  try {
    syncTransitionTextFromRows();
  } catch (error) {
    showError(error);
  }
});

transitionTableBody.addEventListener("change", () => {
  try {
    syncTransitionTextFromRows();
  } catch (error) {
    showError(error);
  }
});

transitionTableBody.addEventListener("click", (event) => {
  if (!event.target.classList.contains("row-delete-button")) {
    return;
  }

  event.target.closest("tr").remove();

  if (!transitionTableBody.children.length) {
    createTransitionRow();
  }

  try {
    syncTransitionTextFromRows();
    resetSimulation();
  } catch (error) {
    showError(error);
  }
});

loadExampleButton.addEventListener("click", () => {
  document.querySelector("#initialState").value = "q0";
  document.querySelector("#acceptStates").value = "qf";
  document.querySelector("#blankSymbol").value = BLANK_SYMBOL;
  document.querySelector("#inputString").value = "yaya";
  document.querySelector("#maxSteps").value = "200";
  loadTransitionRowsFromText(DEFAULT_TRANSITIONS);
  resetSimulation();
});

resetSimulation();
