const $ = (selector) => document.querySelector(selector);

function render(data) {
  $("#model").textContent = data.model;
  $("#account").textContent = data.accountName;
  $("#risk").textContent = `${data.risk}/100 risk`;
  $("#summary").textContent = data.summary;
  $("#write").textContent = `Inserted ${data.writeBack.id} for ${data.writeBack.accountId} at ${new Date(data.writeBack.createdAt).toLocaleString()}.`;
  $("#brief").innerHTML = "";
  $("#playbook").innerHTML = "";

  for (const line of data.ownerBrief) {
    const [label, value] = line.split(": ");
    const card = document.createElement("article");
    card.innerHTML = `<span>${label}</span><strong>${value}</strong>`;
    $("#brief").append(card);
  }

  for (const step of data.recommendedPlaybook) {
    const li = document.createElement("li");
    li.textContent = step;
    $("#playbook").append(li);
  }
}

async function run() {
  $("#run").disabled = true;
  $("#status").textContent = "running";
  try {
    const response = await fetch("/api/agent/run", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ focus: $("#focus").value }),
    });
    render(await response.json());
    $("#status").textContent = "complete";
  } catch (error) {
    $("#status").textContent = "failed";
    $("#summary").textContent = error.message;
  } finally {
    $("#run").disabled = false;
  }
}

$("#run").addEventListener("click", run);
