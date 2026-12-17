# DentAI - Dental Image Analysis

<div align="center">

<img src="https://img.shields.io/badge/Machine%20Learning-YOLO11n-8A2BE2?style=for-the-badge" alt="YOLO11n machine learning" />
<img src="https://img.shields.io/badge/Platform-Web%20Based-00A6A6?style=for-the-badge" alt="Web platform" />
<img src="https://img.shields.io/badge/Inference-Local%20Server-005CED?style=for-the-badge" alt="Local server inference" />

### Experimental Dental Image Analysis Powered by Machine Learning

**An educational dental imaging platform with a Persian dashboard and locally hosted, experimental YOLO-based image analysis.**

<br/>

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?style=flat-square&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)
![PyTorch](https://img.shields.io/badge/PyTorch-EE4C2C?style=flat-square&logo=pytorch&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white)

</div>

---

> **Educational research only.** The model is experimental and has not been clinically validated. It must not be used for diagnosis, screening, treatment decisions, or to rule out disease. A missing detection does not mean an image is healthy.
>
> **Privacy and security:** Use fictional or permitted test images only. The application does not provide the authentication, authorization, encryption at rest, audit controls, or safeguards required for real patient data. Do not expose the unsecured development server to the public internet.

## 📖 About

DentAI is a web-based educational platform for exploring dental imaging workflows. It combines a Persian right-to-left dashboard with a Python backend and an experimental YOLO11n object-detection model.

The active model was trained on panoramic radiographs and produces proposed bounding boxes for five dataset classes. Predictions are preliminary findings that require expert review; the model does not assess all dental conditions.

Image inference runs on the server hosting the platform. It does **not** require an external AI API, but it **does** require the Python backend and model weights; it is not a browser-only application.

## ✨ Features

- 🦷 Experimental analysis of panoramic dental radiographs.
- 🧠 Locally hosted YOLO11n object-detection model.
- 🔍 Image viewer with model-generated bounding boxes.
- ⚠️ Clear distinction between suspected findings and conditions that cannot be assessed.
- 📋 Educational condition list with suggested image types and explicit limitations.
- 📊 Analysis history and report-generation interface.
- 👤 Patient management for **fictional or permitted test data only**.
- 🗂️ Local SQLite storage for records and uploaded images.
- 🌐 Persian right-to-left interface with responsive layouts.
- 🔌 No external AI inference API required.

## 🏗️ Model Architecture

```text
       Uploaded Dental Image
                 │
                 ▼
        FastAPI Backend
                 │
                 ▼
       Local YOLO11n Model
                 │
                 ▼
  Candidate Boxes and Model Scores
                 │
                 ▼
  Educational Results and Reports
                 │
                 ▼
       Expert Review Required
```

### Model Specifications

| Parameter | Value |
|---|---|
| Architecture | Ultralytics YOLO11n |
| Active model | `1.1.0-experimental` |
| Input during evaluation | 320 × 320 pixels |
| Training modality | Panoramic radiographs |
| Training dataset | `darmasrmz/radiograph_dental` |
| Dataset split | 1,375 training / 153 validation / 100 test images |
| Active model classes | 5 dataset classes |
| Inference | Python backend, CPU |
| External AI API | Not required |

The uploaded image type is not automatically verified. A model trained on panoramic radiographs should not be assumed to work for intraoral photographs, CBCT, or other image types.

## 🦷 Active Model Classes

| Model class | Educational description |
|---|---|
| `caries` | Possible dental caries |
| `periapical` | Possible periapical findings |
| `bone` | Possible bone-related findings |
| `impacted` | Possible impacted tooth |
| `periodontal` | Dataset-specific periodontal/furcation findings |

The broader condition list is informational: unsupported conditions are **not evaluated** by the model. Pulp disease, oral cancer, abscess, and periodontal disease cannot be diagnosed definitively from this model's image output alone. It does not automatically determine tooth number or clinical severity.

## 📊 Research Evaluation

The active model's results on the original 153-image validation split were:

| Metric | Result |
|---|---:|
| mAP50 | 20.5% |
| mAP50–95 | 7.7% |
| Precision | 30.7% |
| Recall | 23.4% |

These are **object-detection metrics on a research validation split**, not patient-level diagnostic accuracy. Dataset provenance, patient overlap, label conventions, external generalization, and clinical performance require further investigation. A separate experimental candidate was trained on DENTEX but is **not active**; scores from different datasets or class sets should not be directly compared.

## 🚀 Local Installation

### Requirements

- Python 3.10 or newer
- A CPU-capable environment with enough memory for PyTorch and the model
- Network access during dependency installation

### Setup

```bash
git clone <your-repository-url>
cd <your-repository-folder>

python3 -m venv .venv
source .venv/bin/activate   # Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt

python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8080
```

Open **http://127.0.0.1:8080** in your browser. The development API is available at `/api/docs`. Run the application through FastAPI: opening `index.html` directly or serving it through a static-only web host will not provide the backend or inference.

The active weights are stored at `backend/models/dentai-yolo11n.pt`. SQLite data and uploaded images are written to `backend/data/`; keep this directory private. Changing model weights requires restarting the backend.

## 📁 Project Structure

```text
DentAI/
├── index.html                  # Persian application shell
├── assets/                     # Styles, scripts, and sample assets
├── backend/
│   ├── app/                    # FastAPI, inference, and database
│   ├── models/                 # Model weights and metadata
│   ├── scripts/                # Research and evaluation scripts
│   └── data/                   # Private runtime database and uploads
├── Dockerfile                  # Educational server image
├── compose.yaml                # App and HTTPS reverse proxy
├── Caddyfile                   # HTTPS proxy configuration
└── README.md
```

## 📚 Data and Acknowledgements

- Active model dataset: [darmasrmz/radiograph_dental](https://huggingface.co/datasets/darmasrmz/radiograph_dental). Dataset repository metadata identifies an MIT license; rights and provenance of underlying images still require independent verification.
- Experimental, non-deployed research used [DENTEX](https://huggingface.co/datasets/ibrahimhamamci/DENTEX), listed under CC BY-NC-SA 4.0. Use of its data and derived materials is subject to its terms.
- Detection framework: [Ultralytics](https://github.com/ultralytics/ultralytics); review its licensing terms for your intended use.

## ⚠️ Disclaimer

DentAI is an educational research prototype. Its outputs are model-generated suggestions, **not medical diagnoses**. Performance may differ across image types, devices, institutions, and populations. Clinical assessment, patient safety, privacy, and treatment decisions require qualified professionals and appropriate validation.


### 👨‍💻 Designed & Developed By : Narges Gordpur

<br/>

[![Live Demo](https://img.shields.io/badge/🚀-Live_Demo-success?style=for-the-badge)](https://narges-gordpur.github.io/DentAI/)

</div>
