"""Standalone local GUI for a teacher's own Meshy jobs. No school API or roster."""
from datetime import datetime
import os
from pathlib import Path
from queue import Empty, Queue
import secrets
import subprocess
import sys
import threading
import tkinter as tk
from tkinter import filedialog, messagebox, simpledialog, ttk

if __package__:
    from . import meshy_asset as assets
else:
    import meshy_asset as assets


BG, PAPER, INK, MUTED = "#f0f5f4", "#ffffff", "#183832", "#516a67"
TEAL, TINT, LINE, RED = "#086956", "#e1f4ed", "#ccdfda", "#a13f36"
FONT = "Segoe UI" if sys.platform == "win32" else "TkDefaultFont"
STAGES = ("preview", "refine")
LABELS = ("Shape", "Colour & texture")
SCHOOL_LIMIT = 12 * 1024 * 1024


def new_folder():
    name = datetime.now().strftime("%Y-%m-%d_%H%M%S") + "-" + secrets.token_hex(2)
    return Path.home() / "ParkAssets" / name


def watch(events, stop, folder, stage, key, action, brief, task_id):
    """One worker per studio. Never retry a creation, even after a timeout."""
    try:
        os.environ["MESHY_API_KEY"] = key
        result = assets.run(action, folder, stage=stage, live=True, brief=brief,
                            approve=action in STAGES, task_id=task_id)
        while result["status"] in ("PENDING", "IN_PROGRESS"):
            events.put(("progress", (result["status"], result["progress"])))
            if stop.wait(max(1, result["retry_after"])):
                break
            result = assets.run("status", folder, stage=stage, live=True)
        if stop.is_set():
            final = ("paused", "Monitoring paused. Use Resume to check this task again.")
        elif result["status"] == "SUCCEEDED":
            if not result["downloaded"]:
                events.put(("progress", ("DOWNLOADING", 100)))
                result = assets.run("download", folder, stage=stage, live=True)
            if not result["downloaded"]:
                raise assets.AssetError("Download incomplete. Use Resume to try again.")
            path = folder / result["filename"]
            final = ("done", (path, path.stat().st_size))
        else:
            final = ("error", "Meshy stopped this task. Check your Meshy account before starting another job.")
    except assets.AssetError as exc:
        final = ("error", str(exc))
    except Exception:
        final = ("error", "Could not finish. Check your job folder and use Resume before trying a new job.")
    finally:
        os.environ.pop("MESHY_API_KEY", None)
    events.put(final)


def label(parent, text, size=10, *, fg=INK, bold=False, **kwargs):
    return tk.Label(parent, text=text, bg=parent["bg"], fg=fg, anchor="w", justify="left",
                    font=(FONT, size, "bold" if bold else "normal"), **kwargs)


def button(parent, text, action, *, primary=False):
    return tk.Button(parent, text=text, command=action, relief="flat", bd=0,
                     font=(FONT, 10, "bold"), padx=13, pady=7, cursor="hand2",
                     bg=TEAL if primary else TINT, fg=PAPER if primary else TEAL,
                     activebackground="#145649" if primary else "#cae9de",
                     activeforeground=PAPER if primary else TEAL, disabledforeground="#89aaa4")


class Studio:
    def __init__(self, root):
        self.root = root
        self.existing_key = os.environ.pop("MESHY_API_KEY", "")
        self.events = Queue()
        self.stop = None
        self.folder = new_folder()
        self.stage = "preview"
        self.drafts = {stage: "" for stage in STAGES}
        root.title("Park Studio")
        root.configure(bg=BG)
        root.resizable(False, False)
        root.protocol("WM_DELETE_WINDOW", self.close)
        # Tracebacks may include paths or request details. Show a fixed error.
        root.report_callback_exception = lambda *_: self.note("Could not complete this action.", True)
        pane = tk.Frame(root, bg=BG, padx=22, pady=10)
        pane.pack(fill="both", expand=True)
        top = tk.Frame(pane, bg=BG)
        top.pack(fill="x")
        mark = tk.Canvas(top, width=41, height=41, bg=BG, highlightthickness=0)
        mark.pack(side="left", padx=(0, 10))
        mark.create_oval(1, 1, 40, 40, fill=TEAL, outline="")
        mark.create_line(20, 30, 20, 22, 27, 15, fill="#dcf8b8", width=2.7)
        mark.create_oval(19, 10, 31, 21, fill="#c3f699", outline="")
        mark.create_oval(10, 16, 20, 24, fill="#74dbad", outline="")
        label(top, "Park Studio", 18, bold=True).pack(side="left")
        label(top, "TEACHER WORKSPACE", 9, fg=TEAL, bold=True).pack(side="right")

        work = tk.Frame(pane, bg=BG)
        work.pack(fill="x", pady=(8, 3))
        self.name = label(work, "", 11, bold=True)
        self.name.pack(side="left")
        self.new = button(work, "New", lambda: self.switch(new_folder()))
        self.choose = button(work, "Choose folder", self.choose_folder)
        self.files = button(work, "Show files", self.open_folder)
        for b in (self.files, self.choose, self.new):
            b.pack(side="right", padx=(5, 0))
        self.location = label(pane, "", 9, fg=MUTED, wraplength=570)
        self.location.pack(fill="x", pady=(0, 7))

        form = tk.Frame(pane, bg=PAPER, padx=17, pady=12)
        form.pack(fill="x")
        tabs = tk.Frame(form, bg=PAPER)
        tabs.pack(fill="x", pady=(0, 8))
        self.tabs = []
        for i, stage in enumerate(STAGES):
            tab = button(tabs, f"{i+1}    {LABELS[i]}", lambda s=stage: self.show_stage(s))
            tab.pack(side="left", fill="x", expand=True, padx=(0, 3) if i == 0 else (3, 0))
            self.tabs.append(tab)
        self.question = label(form, "", 12, bold=True)
        self.question.pack(fill="x")
        self.example = label(form, "", 9, fg=MUTED)
        self.example.pack(fill="x", pady=(0, 6))
        self.brief = tk.Text(form, width=62, height=4, font=(FONT, 11), fg=INK, bg="#f8fbfb",
                             wrap="word", relief="flat", padx=10, pady=8, highlightthickness=1,
                             highlightcolor=TEAL, highlightbackground=LINE, undo=False,
                             exportselection=False)
        self.brief.pack(fill="x")
        self.brief.bind("<<Modified>>", self.count)
        detail = tk.Frame(form, bg=PAPER)
        detail.pack(fill="x", pady=(4, 8))
        self.counter = label(detail, "0 / 800", 9, fg=MUTED)
        self.counter.pack(side="right")
        label(detail, "English only. Omit names, school details and links.", 9, fg=MUTED).pack(side="left")
        keyrow = tk.Frame(form, bg=PAPER)
        keyrow.pack(fill="x")
        label(keyrow, "Meshy API key", bold=True).pack(side="left")
        label(keyrow, "Using environment key unless replaced" if self.existing_key
              else "Kept in memory for this session", 9, fg=MUTED).pack(side="right")
        self.key = tk.Entry(form, show="●", relief="flat", font=(FONT, 11), bg="#f8fbfb",
                            highlightthickness=1, highlightbackground=LINE, highlightcolor=TEAL,
                            exportselection=False)
        self.key.pack(fill="x", ipady=5, pady=(5, 13))
        self.key.bind("<<Copy>>", lambda _: "break")
        self.key.bind("<<Cut>>", lambda _: "break")
        controls = tk.Frame(form, bg=PAPER)
        controls.pack(fill="x")
        self.create = button(controls, "", self.confirm, primary=True)
        self.create.pack(side="left", fill="x", expand=True)
        self.resume = button(controls, "Resume", lambda: self.start("status"))
        self.resume.pack(side="left", padx=6)
        self.recover = button(controls, "Recover ID", self.recover_task)
        self.recover.pack(side="left")

        progress = tk.Frame(pane, bg=BG)
        progress.pack(fill="x", pady=(8, 4))
        self.message = label(progress, "", 10, wraplength=485, bold=True)
        self.message.pack(side="left")
        self.pause = button(progress, "Pause", self.pause_watch)
        self.pause.pack(side="right")
        self.pause.configure(state="disabled")
        style = ttk.Style(root)
        style.theme_use("clam")
        style.configure("Park.Horizontal.TProgressbar", background=TEAL, troughcolor="#dae7e3",
                        bordercolor=BG, lightcolor=TEAL, darkcolor=TEAL, thickness=6)
        self.bar = ttk.Progressbar(pane, style="Park.Horizontal.TProgressbar", maximum=100)
        self.bar.pack(fill="x")
        self.output = label(pane, "", 9, fg=MUTED, wraplength=570)
        self.output.pack(fill="x", pady=(6, 0))
        label(pane, "Preview and publish at /park?view=teacher    ·    School limit 12 MiB", 9,
              fg=TEAL).pack(fill="x", pady=(6, 0))
        self.switch(self.folder)

    def note(self, text, error=False):
        self.message.configure(text=text, fg=RED if error else INK)

    def count(self, _):
        if self.brief.edit_modified():
            n = len(self.brief.get("1.0", "end-1c"))
            self.counter.configure(text=f"{n} / 800", fg=RED if n > 800 else MUTED)
            self.brief.edit_modified(False)

    def switch(self, folder):
        if folder.resolve().is_relative_to(assets.ROOT):
            self.note("Choose a private folder outside the repository.", True)
            return
        self.folder = folder
        self.drafts = {stage: "" for stage in STAGES}
        self.brief.delete("1.0", "end")
        self.name.configure(text=folder.name if len(folder.name) <= 24 else folder.name[:21]+"…")
        self.location.configure(text=str(folder))
        self.show_stage("refine" if (folder / "preview.glb").is_file() else "preview")

    def choose_folder(self):
        initial = self.folder.parent if self.folder.parent.is_dir() else Path.home()
        directory = filedialog.askdirectory(parent=self.root, initialdir=str(initial),
                                             title="Choose a private folder for one object")
        if directory:
            if directory.startswith(("//", "\\\\")):
                self.note("Choose a local folder.", True)
                return
            self.switch(Path(directory))

    def open_folder(self):
        if self.stop or not self.folder.is_dir():
            self.note("The folder is created when you start a job.")
            return
        if sys.platform == "win32":
            os.startfile(self.folder)
        else:
            subprocess.Popen(["open" if sys.platform == "darwin" else "xdg-open", str(self.folder)])

    def show_stage(self, stage):
        self.drafts[self.stage] = self.brief.get("1.0", "end-1c")
        self.stage = stage
        for tab, key in zip(self.tabs, STAGES):
            tab.configure(bg=TEAL if key == stage else TINT, fg=PAPER if key == stage else TEAL)
        shape = stage == "preview"
        self.question.configure(text="Describe the object" if shape else "Describe the materials and colours")
        self.example.configure(text="Try a curved wooden bench with fern patterns carved into the back."
                               if shape else "Try pale oak, moss-green enamel and brushed brass details.")
        self.brief.delete("1.0", "end")
        self.brief.insert("1.0", self.drafts[stage])
        self.create.configure(text="Review shape request" if shape else "Review texture request")
        path = self.folder / (stage+".glb")
        if path.is_file() and not path.is_symlink():
            self.complete(path, path.stat().st_size)
        else:
            self.bar["value"] = 0
            self.output.configure(text="Resume checks an existing task. It never creates a new one.")
            self.note("No credits spent until you approve a request." if shape
                      else "Review preview.glb before adding textures.")

    def complete(self, path, size):
        self.bar["value"] = 100
        self.output.configure(text=f"{path}   ·   {size/1048576:.2f} MiB")
        if size > SCHOOL_LIMIT:
            self.note("Over 12 MiB. Reduce the file size before school publication.", True)
        elif self.stage == "preview":
            self.note("Open preview.glb to review the shape before step 2.")
        else:
            self.note("Review refine.glb in the teacher park before publishing.")

    def confirm(self):
        if self.stop:
            return
        try:
            brief = assets._brief(self.brief.get("1.0", "end-1c"))
            assets.run(self.stage, self.folder, brief=brief)  # Offline preflight.
        except assets.AssetError as exc:
            self.note(str(exc), True)
            return
        if not (self.key.get().strip() or self.existing_key):
            self.note("Enter your Meshy API key to continue.", True)
            return
        shape = self.stage == "preview"
        if (self.folder / (self.stage + ".glb")).exists():
            self.note("This stage already has a file. Choose New for a different object.", True)
            return
        if not shape and not (self.folder / "preview.glb").is_file():
            self.note("Download and inspect the shape before requesting textures.", True)
            return
        title = "Create a paid shape?" if shape else "Create paid textures?"
        action = ("Generate one untextured model with Meshy T2.5, targeting 25,000 faces."
                  if shape else "Apply Meshy 7 textures and 2K PBR maps to the preview you reviewed.")
        if messagebox.askyesno(title, f"{action}\n\n{brief}\n\n"
                               "Confirm this is your anonymous art brief. Sending it to Meshy "
                               "will spend credits at your account rate. Continue?",
                               default="no", icon="warning", parent=self.root):
            self.start(self.stage, brief=brief)

    def recover_task(self):
        value = simpledialog.askstring("Recover task", "Enter the matching task ID from Meshy history.\n"
                                       "Use this only after an interrupted submission.", parent=self.root)
        if value:
            self.start("recover", task_id=value.strip())

    def start(self, action, brief=None, task_id=None):
        key = self.key.get().strip() or self.existing_key
        if not key or self.stop:
            self.note("Enter your Meshy API key first.", True)
            return
        self.stop = threading.Event()
        self.controls(False)
        self.bar["value"] = 0
        self.note("Submitting your approved request…" if action in STAGES else "Checking task status…")
        self.output.configure(text="Pausing stops local checks only. A submitted job can still spend credits.")
        threading.Thread(target=watch, daemon=True, args=(
            self.events, self.stop, self.folder, self.stage, key, action, brief, task_id)).start()
        self.root.after(120, self.poll)

    def controls(self, enabled):
        for control in [*self.tabs, self.key, self.brief, self.create, self.resume, self.recover,
                        self.new, self.choose, self.files]:
            control.configure(state="normal" if enabled else "disabled")
        self.pause.configure(state="disabled" if enabled else "normal")

    def pause_watch(self):
        if self.stop:
            self.stop.set()
            self.note("Pausing after the current request…")
            self.pause.configure(state="disabled")

    def poll(self):
        try:
            kind, value = self.events.get_nowait()
        except Empty:
            self.root.after(160, self.poll)
            return
        if kind == "progress":
            status, progress = value
            self.bar["value"] = progress
            if not self.stop.is_set():
                self.note({"PENDING": "Waiting in the Meshy queue…",
                           "IN_PROGRESS": f"Building your object · {progress}%",
                           "DOWNLOADING": "Downloading and checking the model…"}[status])
            self.root.after(100, self.poll)
            return
        self.stop = None
        self.controls(True)
        if kind == "done":
            self.complete(*value)
        else:
            self.note(value, kind == "error")
            self.output.configure(text="Choose this folder and Resume to reconnect without resubmitting.")

    def close(self):
        if self.stop:
            if not messagebox.askyesno("Stop monitoring?", "Closing does not cancel a submitted Meshy task. "
                                       "Keep the job folder to resume later.", default="no", parent=self.root):
                return
            self.stop.set()
        self.existing_key = ""
        self.root.destroy()


if __name__ == "__main__":
    app = tk.Tk()
    Studio(app)
    app.mainloop()
