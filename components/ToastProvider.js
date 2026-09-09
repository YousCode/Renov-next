// components/ToastProvider.js
// Un seul ToastContainer pour toute l'app : les pages appellent juste toast().

"use client";

import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

export default function ToastProvider() {
  return <ToastContainer position="bottom-center" autoClose={2500} hideProgressBar newestOnTop />;
}
