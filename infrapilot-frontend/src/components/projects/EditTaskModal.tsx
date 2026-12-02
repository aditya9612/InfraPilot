import { useState, useEffect, useRef } from "react";
import Modal from "../common/Modal";
import toast from "react-hot-toast";
import { boqService } from "../../services/boqService";
import { projectService } from "../../services/projectService";

import { masterService } from "../../services/masterService";
import type { BoqItem } from "../../types/boq";
import type { Task, TaskStatus, ProjectMember } from "../../types/project";
import { Mic, Square, Trash, Briefcase, ListTodo, UserCircle, Activity, FileText, Check, Upload } from "lucide-react";
import { getFullImageUrl } from "../../utils/imageUtils";
import { CustomSelect } from "../common/CustomDropdown";

interface EditTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  task: Task | null;
  members: ProjectMember[];
  onSubmit?: (taskData: any) => void;
}

const EditTaskModal = ({
  isOpen,
  onClose,
  task,
  members,
  onSubmit,
}: EditTaskModalProps) => {
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    priority: 1,
    status: "Planned" as TaskStatus,
    start_date: "",
    end_date: "",
    actual_start_date: "",
    actual_end_date: "",
    assigned_user_id: 0 as string | number,
    completion_percentage: 0,
    boq_id: "" as string | number,
    milestone_id: "" as string | number,
    activity_type_id: "" as string | number,
    remove_audio: false,
    remove_image: false,
  });

  const [boqItems, setBoqItems] = useState<BoqItem[]>([]);
  const [milestones, setMilestones] = useState<any[]>([]);
  const [activityTypes, setActivityTypes] = useState<any[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);

  // Audio Recording State
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<any>(null);

  // File State & Refs
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [instructionImage, setInstructionImage] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const isPriorityTouched = useRef(false);

  const PRIORITY_LABEL_MAP: Record<string, number> = {
    HIGH: 1, High: 1,
    MEDIUM: 2, Medium: 2,
    LOW: 3, Low: 3,
    CRITICAL: 4, Critical: 4,
  };

  const PRIORITY_NUM_TO_ENUM: Record<number, string> = {
    1: "High",
    2: "Medium",
    3: "Low",
    4: "Critical",
  };

  const sanitizePriority = (p: any): number => {
    if (typeof p === 'number' && !isNaN(p)) return p;
    if (typeof p === 'string') {
      const trimmed = p.trim();
      const asNum = parseInt(trimmed, 10);
      if (!isNaN(asNum)) return asNum;
      return PRIORITY_LABEL_MAP[trimmed] ?? PRIORITY_LABEL_MAP[trimmed.toUpperCase()] ?? 3;
    }
    return 3;
  };

  const toPriorityPayload = (p: any): string | number => {
    if (typeof p === 'string') {
      const upper = p.trim().toUpperCase();
      if (upper === 'HIGH') return 'High';
      if (upper === 'MEDIUM') return 'Medium';
      if (upper === 'LOW') return 'Low';
      if (upper === 'CRITICAL') return 'Critical';
      const asNum = parseInt(upper, 10);
      if (!isNaN(asNum) && PRIORITY_NUM_TO_ENUM[asNum]) return PRIORITY_NUM_TO_ENUM[asNum];
      return p;
    }
    if (typeof p === 'number' && PRIORITY_NUM_TO_ENUM[p]) {
      return PRIORITY_NUM_TO_ENUM[p];
    }
    return sanitizePriority(p);
  };

  useEffect(() => {
    if (task) {
      isPriorityTouched.current = false;
      // Resolve assigned_user_id — may come from assigned_user_id or first entry in assigned_users
      const resolvedUserId = (() => {
        if (task.assigned_user_id) return task.assigned_user_id;
        const users = (task as any).assigned_users;
        if (Array.isArray(users) && users.length > 0) {
          const u = users[0];
          return typeof u === 'object' ? (u.user_id || u.id) : u;
        }
        return "";
      })();

      setFormData({
        title: task.title,
        description: task.description,
        priority: sanitizePriority(task.priority),
        status: task.status,
        start_date: task.start_date || "",
        end_date: task.end_date || "",
        actual_start_date: (task as any).actual_start_date ? (task as any).actual_start_date.split('T')[0] : "",
        actual_end_date: (task as any).actual_end_date ? (task as any).actual_end_date.split('T')[0] : "",
        assigned_user_id: resolvedUserId,
        completion_percentage: task.completion_percentage,
        boq_id: task.boq_id ? String(task.boq_id) : "",
        milestone_id: task.milestone_id ? String(task.milestone_id) : "",
        activity_type_id: task.activity_type_id ? String(task.activity_type_id) : "",
        remove_audio: false,
        remove_image: false,
      });
      // Clear files/recordings when task changes
      setAudioBlob(null);
      setAudioUrl(null);
      setAudioFile(null);
      setInstructionImage(null);
      setImagePreviewUrl(null);
      setRecordingDuration(0);
    }
  }, [task]);

  useEffect(() => {
    const fetchData = async () => {
      if (!task) return;
      try {
        const [boqRes, milestoneRes, activityRes] = await Promise.all([
          boqService.getBoqs({ project_id: task.project_id }),
          projectService.getMilestones(task.project_id),
          masterService.getEntities("activity-types")
        ]);
        setBoqItems(boqRes.items || []);
        setMilestones(milestoneRes || []);
        setActivityTypes(activityRes || []);
      } catch (error) {
        console.error("Failed to fetch data for task editing:", error);
      }
    };
    if (isOpen && task) {
      fetchData();
    }
  }, [isOpen, task]);

  // Audio Recording Handlers
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = "audio/webm";

      const mediaRecorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = mediaRecorder;
      const chunks: BlobPart[] = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunks, { type: mimeType });
        if (blob.size < 100) return;
        setAudioBlob(blob);
        setAudioUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start(200);
      setIsRecording(true);
      setRecordingDuration(0);
      timerRef.current = setInterval(() => {
        setRecordingDuration(prev => prev + 1);
      }, 1000);
    } catch (err) {
      console.error("Failed to start recording:", err);
      toast.error("Microphone access denied.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      clearInterval(timerRef.current);
    }
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    if (name === "priority") {
      isPriorityTouched.current = true;
    }
    setFormData((prev) => ({
      ...prev,
      [name]: ["priority", "assigned_user_id", "completion_percentage", "boq_id", "milestone_id", "activity_type_id"].includes(name)
        ? (value ? (name === "priority" ? sanitizePriority(value) : parseInt(value)) : "")
        : value,
    }));
    if (errors[name]) {
      setErrors((prev) => {
        const { [name]: _, ...rest } = prev;
        return rest;
      });
    }
  };

  const handleSelectChange = (name: string, value: string | number) => {
    if (name === "priority") {
      isPriorityTouched.current = true;
    }
    setFormData((prev) => ({
      ...prev,
      [name]: ["priority", "assigned_user_id", "completion_percentage", "boq_id", "milestone_id", "activity_type_id"].includes(name)
        ? (value ? (name === "priority" ? sanitizePriority(value) : parseInt(value as string)) : "")
        : value,
    }));
    if (errors[name]) {
      setErrors((prev) => {
        const { [name]: _, ...rest } = prev;
        return rest;
      });
    }
  };


  const handleImageChange = (file: File | null) => {
    setInstructionImage(file);
    if (file) {
      setImagePreviewUrl(URL.createObjectURL(file));
      setFormData((prev) => ({ ...prev, remove_image: false }));
    } else {
      setImagePreviewUrl(null);
    }
  };

  const isValidYear = (dateStr: string) => {
    if (!dateStr) return true;
    const year = parseInt(dateStr.split('-')[0], 10);
    return !isNaN(year) && year >= 1970 && year <= 2099;
  };

  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (!formData.title || !formData.title.trim()) newErrors.title = "Title is required.";
    if (formData.start_date && !isValidYear(formData.start_date)) {
      newErrors.start_date = "Please enter a valid year between 1970 and 2099.";
    }
    if (formData.end_date && !isValidYear(formData.end_date)) {
      newErrors.end_date = "Please enter a valid year between 1970 and 2099.";
    }
    if (formData.actual_start_date && !isValidYear(formData.actual_start_date)) {
      newErrors.actual_start_date = "Please enter a valid year between 1970 and 2099.";
    }
    if (formData.actual_end_date && !isValidYear(formData.actual_end_date)) {
      newErrors.actual_end_date = "Please enter a valid year between 1970 and 2099.";
    }

    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) {
      toast.error("Please fill required fields and fix validation errors.");
    }
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate() || !task) return;

    setIsLoading(true);
    try {
      let submitData: any;
      const hasFiles = audioBlob || audioFile || instructionImage;

      // If user did not touch priority, preserve task.priority exactly so updates without changes don't alter priority
      const finalPriority = isPriorityTouched.current
        ? toPriorityPayload(formData.priority)
        : (task.priority !== undefined && task.priority !== null && String(task.priority).trim() !== ""
            ? toPriorityPayload(task.priority)
            : toPriorityPayload(formData.priority));

      if (hasFiles) {
        const form = new FormData();
        form.append("task_id", String(task.id));
        form.append("project_id", String(task.project_id));
        form.append("title", formData.title);
        form.append("description", formData.description);
        form.append("priority", String(finalPriority));
        form.append("status", formData.status);
        if (formData.start_date) form.append("start_date", formData.start_date);
        if (formData.end_date) form.append("end_date", formData.end_date);
        if (formData.actual_start_date) form.append("actual_start_date", formData.actual_start_date);
        if (formData.actual_end_date) form.append("actual_end_date", formData.actual_end_date);
        form.append("assigned_user_id", String(formData.assigned_user_id));
        form.append("completion_percentage", String(formData.completion_percentage));
        form.append("percentage", String(formData.completion_percentage));

        if (formData.boq_id) form.append("boq_id", String(formData.boq_id));
        if (formData.milestone_id) form.append("milestone_id", String(formData.milestone_id));
        if (formData.activity_type_id) form.append("activity_type_id", String(formData.activity_type_id));

        form.append("remove_audio", String(formData.remove_audio));
        form.append("remove_image", String(instructionImage ? false : formData.remove_image));

        if (audioBlob) form.append("audio_file", audioBlob, "recording.webm");
        else if (audioFile) form.append("audio_file", audioFile);

        if (instructionImage) form.append("instruction_image", instructionImage);

        form.append("activity_name", formData.title);

        const uid = formData.assigned_user_id ? String(formData.assigned_user_id) : "";
        if (uid) {
          form.append("engineer_id", uid);
          form.append("assigned_to", uid);
          form.append("user_id", uid);
          form.append("assigned_user_ids", uid); // Additional fallback
          form.append("assigned_users", uid); // Array mapping fallback
        }
        submitData = form;
      } else {
        submitData = {
          task_id: task.id,
          project_id: task.project_id,
          title: formData.title,
          description: formData.description,
          priority: finalPriority,
          status: formData.status,
          ...(formData.start_date ? { start_date: formData.start_date } : {}),
          ...(formData.end_date ? { end_date: formData.end_date } : {}),
          ...(formData.actual_start_date ? { actual_start_date: formData.actual_start_date } : { actual_start_date: null }),
          ...(formData.actual_end_date ? { actual_end_date: formData.actual_end_date } : { actual_end_date: null }),
          assigned_user_id: formData.assigned_user_id ? Number(formData.assigned_user_id) : null,
          completion_percentage: Number(formData.completion_percentage),
          percentage: Number(formData.completion_percentage),
          boq_id: formData.boq_id ? Number(formData.boq_id) : null,
          milestone_id: formData.milestone_id ? Number(formData.milestone_id) : null,
          activity_type_id: formData.activity_type_id ? Number(formData.activity_type_id) : null,
          activity_name: formData.title,
          engineer_id: formData.assigned_user_id ? Number(formData.assigned_user_id) : null,
          assigned_to: formData.assigned_user_id ? Number(formData.assigned_user_id) : null,
          user_id: formData.assigned_user_id ? Number(formData.assigned_user_id) : null,
          assigned_user_ids: formData.assigned_user_id ? String(formData.assigned_user_id) : "",
          assigned_users: formData.assigned_user_id ? String(formData.assigned_user_id) : "",
          remove_audio: formData.remove_audio,
          remove_image: formData.remove_image,
        };
      }

      if (onSubmit) {
        await onSubmit(submitData);
      }
      onClose();
    } catch (error) {
      toast.error("Failed to update task");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Edit Task"
      maxWidth="max-w-3xl"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-50 rounded-xl transition-colors"
          >
            Cancel
          </button>
          <button
            form="edit-task-form"
            type="submit"
            disabled={isLoading}
            className="px-8 py-2.5 bg-amber-500 text-white text-sm font-bold rounded-xl shadow-lg shadow-amber-500/20 hover:bg-amber-600 transition-all flex items-center gap-2 active:scale-95 disabled:opacity-50"
          >
            {isLoading ? "Saving..." : "Update Task"}
          </button>
        </>
      }
    >
      <form id="edit-task-form" onSubmit={handleSubmit} noValidate className="space-y-6 font-inter">
        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800 mb-4 border-b border-slate-50 pb-2">
            Basic Information
          </h3>

          <div className="space-y-4">
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
                Voice Note
              </label>
              <div className="flex items-center gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                {!isRecording && !audioBlob && !task?.audio_file && !task?.audio_instruction_url && (
                  <button
                    type="button"
                    onClick={startRecording}
                    className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center hover:bg-emerald-100 transition-colors shrink-0"
                  >
                    <Mic className="w-5 h-5" />
                  </button>
                )}

                {isRecording && (
                  <>
                    <button
                      type="button"
                      onClick={stopRecording}
                      className="w-10 h-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center hover:bg-rose-100 transition-colors animate-pulse shrink-0"
                    >
                      <Square className="w-5 h-5 fill-current" />
                    </button>
                    <div className="flex items-center gap-2 text-rose-500 font-medium">
                      <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping"></span>
                      {formatDuration(recordingDuration)}
                    </div>
                  </>
                )}

                {audioUrl && !isRecording && (
                  <>
                    <audio src={audioUrl} controls className="h-8 flex-1" />
                    <button
                      type="button"
                      onClick={() => { setAudioBlob(null); setAudioUrl(null); }}
                      className="p-2 text-slate-400 hover:text-rose-500 transition-colors shrink-0"
                    >
                      <Trash className="w-4 h-4" />
                    </button>
                  </>
                )}

                {!isRecording && !audioBlob && (task?.audio_file || task?.audio_instruction_url) && (
                  <div className="flex flex-col sm:flex-row items-center gap-3 w-full">
                    {!formData.remove_audio && (
                      <audio preload="none" controls src={getFullImageUrl(task?.audio_file || (task as any)?.audio_instruction_url || "")} className="h-8 max-w-[200px] w-full" />
                    )}
                    <span className="text-xs text-slate-600 font-medium whitespace-nowrap">Existing Audio</span>
                  </div>
                )}

                {!isRecording && !audioBlob && !task?.audio_file && !task?.audio_instruction_url && (
                  <span className="text-sm text-slate-400">Record a new voice note</span>
                )}
              </div>
              <div className="mt-2">
                <div
                  onClick={() => audioInputRef.current?.click()}
                  className="w-full flex items-center justify-between px-3 py-2 bg-white border border-slate-200 hover:border-primary/50 focus-within:ring-2 focus-within:ring-primary/20 rounded-xl cursor-pointer transition-all group select-none"
                  title="Click anywhere to upload audio file"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="bg-slate-100 group-hover:bg-slate-200 text-slate-700 px-3 py-1 rounded-lg text-xs font-semibold transition-colors shrink-0">
                      Choose File
                    </span>
                    <span className="text-xs text-slate-500 truncate">
                      {audioFile ? audioFile.name : "No file chosen"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {audioFile && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setAudioFile(null);
                          if (audioInputRef.current) audioInputRef.current.value = "";
                        }}
                        className="p-1 text-slate-400 hover:text-rose-500 rounded-lg transition-colors"
                        title="Remove selected file"
                      >
                        <Trash className="w-4 h-4" />
                      </button>
                    )}
                    <Upload className="w-4 h-4 text-slate-400 group-hover:text-primary transition-colors shrink-0" />
                  </div>
                  <input
                    ref={audioInputRef}
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={(e) => setAudioFile(e.target.files?.[0] || null)}
                  />
                </div>
              </div>
              {/* remove_audio flag */}
              {(task?.audio_file || task?.audio_instruction_url) && (
                <label className="mt-2 flex items-center gap-2 cursor-pointer select-none w-fit">
                  <input
                    type="checkbox"
                    checked={formData.remove_audio}
                    onChange={(e) => setFormData({ ...formData, remove_audio: e.target.checked })}
                    className="w-4 h-4 rounded accent-rose-500 cursor-pointer"
                  />
                  <span className="text-xs font-semibold text-rose-500">Remove existing audio</span>
                </label>
              )}
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
                Instruction Image
              </label>

              {/* If a replacement image is selected: show new image preview, replacing existing */}
              {imagePreviewUrl ? (
                <div className="mb-3 flex items-center gap-4 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  <img
                    src={imagePreviewUrl}
                    alt="Replacement Preview"
                    className="h-16 w-16 object-cover rounded shadow-sm border border-slate-200 shrink-0"
                  />
                  <div className="flex-1">
                    <span className="text-sm text-slate-700 font-medium block">New image selected</span>
                    <span className="text-xs text-emerald-600 font-semibold">Will replace existing image upon saving</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setInstructionImage(null);
                      setImagePreviewUrl(null);
                      if (imageInputRef.current) imageInputRef.current.value = "";
                    }}
                    className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg transition-colors"
                    title="Cancel replacement"
                  >
                    <Trash className="w-4 h-4" />
                  </button>
                </div>
              ) : (task?.instruction_image || (task as any)?.instruction_image_url) && !formData.remove_image ? (
                <div className="mb-3 flex items-center gap-4 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  <img
                    src={getFullImageUrl(task?.instruction_image || (task as any)?.instruction_image_url)}
                    alt="Existing Instruction"
                    className="h-16 w-16 object-cover rounded shadow-sm border border-slate-200 shrink-0"
                  />
                  <div className="flex-1">
                    <span className="text-sm text-slate-600 font-medium">Existing Image</span>
                  </div>
                </div>
              ) : null}

              {/* Clickable anywhere file upload container */}
              <div
                onClick={() => imageInputRef.current?.click()}
                className="w-full flex items-center justify-between px-4 py-2.5 bg-white border border-slate-200 hover:border-primary/50 focus-within:ring-2 focus-within:ring-primary/20 rounded-xl cursor-pointer transition-all group select-none"
                title="Click anywhere to upload instruction image"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="bg-slate-100 group-hover:bg-slate-200 text-slate-700 px-3 py-1 rounded-lg text-xs font-semibold transition-colors shrink-0">
                    Choose File
                  </span>
                  <span className="text-sm text-slate-500 truncate">
                    {instructionImage ? instructionImage.name : "No file chosen"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {instructionImage && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setInstructionImage(null);
                        setImagePreviewUrl(null);
                        if (imageInputRef.current) imageInputRef.current.value = "";
                      }}
                      className="p-1 text-slate-400 hover:text-rose-500 rounded-lg transition-colors"
                      title="Remove selected file"
                    >
                      <Trash className="w-4 h-4" />
                    </button>
                  )}
                  <Upload className="w-4 h-4 text-slate-400 group-hover:text-primary transition-colors shrink-0" />
                </div>
                <input
                  ref={imageInputRef}
                  type="file"
                  name="instruction_image"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleImageChange(e.target.files?.[0] || null)}
                />
              </div>

              {/* remove_image flag */}
              {(task?.instruction_image || (task as any)?.instruction_image_url) && !instructionImage && (
                <label className="mt-2 flex items-center gap-2 cursor-pointer select-none w-fit">
                  <input
                    type="checkbox"
                    checked={formData.remove_image}
                    onChange={(e) => setFormData({ ...formData, remove_image: e.target.checked })}
                    className="w-4 h-4 rounded accent-rose-500 cursor-pointer"
                  />
                  <span className="text-xs font-semibold text-rose-500">Remove existing image</span>
                </label>
              )}
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
                Task Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                name="title"
                value={formData.title}
                onChange={handleChange}
                required
                className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all placeholder:text-slate-300"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
                Description
              </label>
              <textarea
                name="description"
                rows={4}
                value={formData.description}
                onChange={handleChange}
                className="w-full px-4 py-3 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all placeholder:text-slate-300 resize-none"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex-1">
                <CustomSelect
                  label="Priority"
                  icon={Briefcase}
                  required
                  value={formData.priority}
                  onChange={(val) => handleSelectChange('priority', val)}
                  options={[
                    { id: 1, label: 'High' },
                    { id: 2, label: 'Medium' },
                    { id: 3, label: 'Low' },
                    { id: 4, label: 'Critical' },
                  ]}
                  error={errors.priority}
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
                  Start Date
                </label>
                <input
                  type="date"
                  name="start_date"
                  min="1970-01-01"
                  max="2099-12-31"
                  value={formData.start_date ? formData.start_date.split('T')[0] : ""}
                  onChange={handleChange}
                  className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all"
                />
                {errors.start_date && (
                  <p className="text-xs text-rose-500 mt-1">{errors.start_date}</p>
                )}
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
                  End Date
                </label>
                <input
                  type="date"
                  name="end_date"
                  min="1970-01-01"
                  max="2099-12-31"
                  value={formData.end_date ? formData.end_date.split('T')[0] : ""}
                  onChange={handleChange}
                  className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all"
                />
                {errors.end_date && (
                  <p className="text-xs text-rose-500 mt-1">{errors.end_date}</p>
                )}
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
                  Actual Start Date
                </label>
                <input
                  type="date"
                  name="actual_start_date"
                  min="1970-01-01"
                  max="2099-12-31"
                  value={formData.actual_start_date ? formData.actual_start_date.split('T')[0] : ""}
                  onChange={handleChange}
                  className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all"
                />
                {errors.actual_start_date && (
                  <p className="text-xs text-rose-500 mt-1">{errors.actual_start_date}</p>
                )}
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
                  Actual End Date
                </label>
                <input
                  type="date"
                  name="actual_end_date"
                  min="1970-01-01"
                  max="2099-12-31"
                  value={formData.actual_end_date ? formData.actual_end_date.split('T')[0] : ""}
                  onChange={handleChange}
                  className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all"
                />
                {errors.actual_end_date && (
                  <p className="text-xs text-rose-500 mt-1">{errors.actual_end_date}</p>
                )}
              </div>

              <div className="flex-1">
                <CustomSelect
                  label="Status"
                  icon={Activity}
                  value={formData.status}
                  onChange={(val) => handleSelectChange('status', val)}
                  options={[
                    { id: 'Planned', label: 'Planned' },
                    { id: 'In Progress', label: 'In Progress' },
                    { id: 'Completed', label: 'Completed' },
                    { id: 'Cancelled', label: 'Cancelled' },
                  ]}
                />
              </div>

              <div className="flex-1">
                <CustomSelect
                  label="Assigned User"
                  icon={UserCircle}
                  placeholder="Select User"
                  value={formData.assigned_user_id}
                  onChange={(val) => handleSelectChange('assigned_user_id', val)}
                  options={members.map((m) => ({ id: m.user_id, label: m.full_name }))}
                  error={errors.assigned_user_id}
                />
              </div>

              <div className="flex-1">
                <CustomSelect
                  label="Activity Type"
                  icon={ListTodo}
                  placeholder="None"
                  value={formData.activity_type_id}
                  onChange={(val) => handleSelectChange('activity_type_id', val)}
                  options={[
                    { id: '', label: 'None' },
                    ...activityTypes.map((a: any) => ({ id: a.id, label: a.activity_name || a.name }))
                  ]}
                />
              </div>

              <div className="flex-1">
                <CustomSelect
                  label="Milestone"
                  icon={Check}
                  placeholder="None"
                  value={formData.milestone_id}
                  onChange={(val) => handleSelectChange('milestone_id', val)}
                  options={[
                    { id: '', label: 'None' },
                    ...milestones.map((m: any) => ({ id: m.id, label: m.title || m.name }))
                  ]}
                />
              </div>

              <div className="flex-1">
                <CustomSelect
                  label="BOQ Link"
                  icon={FileText}
                  placeholder="None"
                  value={formData.boq_id}
                  onChange={(val) => handleSelectChange('boq_id', val)}
                  options={[
                    { id: '', label: 'None' },
                    ...boqItems.map((b: any) => ({ id: b.id, label: b.item_name }))
                  ]}
                />
              </div>

              <div className="col-span-1 md:col-span-2">
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
                  Completion Percentage
                </label>
                <div className="flex items-center gap-4">
                  <input
                    type="range"
                    name="completion_percentage"
                    min="0"
                    max="100"
                    value={formData.completion_percentage}
                    onChange={handleChange}
                    className="flex-1 h-2 bg-slate-200 rounded-lg cursor-pointer accent-primary"
                  />
                  <span className="text-sm font-bold text-slate-600 min-w-[40px]">{formData.completion_percentage}%</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </form>
    </Modal >
  );
};

export default EditTaskModal;
