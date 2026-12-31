import { start, add, heading, link } from "/assets/js/app.js";
import { report } from "/assets/js/report.js";
start(async (view) => { add(view, heading("Reports", "What was collected from you, using the weights companies confirmed."), ...report("Your report fills in after your first collection.", link("/Recyclables.html", "Request a pickup"))); });
