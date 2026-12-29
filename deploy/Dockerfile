FROM python:3.13-slim-bookworm@sha256:f0fa218d5b06f9b9235024fa061cde2cb141f726de52134471053d2d9b5324a3
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY requirements-production.txt ./
RUN pip install --no-cache-dir --requirement requirements-production.txt
COPY *.py teaching_profiles.json knowledge_seeds.json demo_questions.json ./
COPY bank_data/practice_screenshots_v1.json bank_data/exam_points_v1.json bank_data/paper_chapters_v1.json bank_data/
COPY web/ web/
COPY deploy/launch.py deploy/grants.sql deploy/
USER 65532:65532
ENTRYPOINT ["python", "-m", "deploy.launch"]
