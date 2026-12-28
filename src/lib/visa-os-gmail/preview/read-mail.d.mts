export declare function readMail(raw: string): {
  headers: string;
  text: string;
  html: string;
  images: Array<{ id: string; mime: string; data: string }>;
};
