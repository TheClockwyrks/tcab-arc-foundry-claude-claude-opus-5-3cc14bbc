import "./style.css";
import { App } from "./app";
import { installFoundry } from "./debug";

const canvas = document.getElementById("stage") as HTMLCanvasElement;
const app = new App(canvas);
installFoundry(app);
void app.boot();
