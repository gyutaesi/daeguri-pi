FROM python:3.12-alpine
WORKDIR /app
RUN pip install --no-cache-dir paho-mqtt==2.1.0
COPY bridge.py /app/bridge.py
CMD ["python3", "-u", "/app/bridge.py"]
