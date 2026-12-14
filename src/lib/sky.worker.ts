import { layoutStars } from "./sky";

self.onmessage = ({ data }) => {
  const { inputs, width, height, guest } = data;
  self.postMessage(layoutStars(inputs, width, height, guest));
};
