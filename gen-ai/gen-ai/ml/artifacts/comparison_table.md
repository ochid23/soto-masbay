| Model | Accuracy | F1 macro | Recall negatif | Precision negatif | F1 negatif | F1 positif |
|---|---|---|---|---|---|---|
| Baseline (kelas mayoritas) | 0.8947 | 0.4722 | 0.0000 | 0.0000 | 0.0000 | 0.9444 |
| SVM default | 0.9345 | 0.7877 | 0.4889 | 0.8148 | 0.6111 | 0.9642 |
| SVM class_weight=balanced | 0.9345 | 0.8152 | 0.6222 | 0.7179 | 0.6667 | 0.9637 |
| Random Forest default | 0.9134 | 0.6279 | 0.1778 | 1.0000 | 0.3019 | 0.9538 |
| Random Forest class_weight=balanced | 0.9095 | 0.6041 | 0.1481 | 0.9524 | 0.2564 | 0.9518 |
| SVM tuned **(terpilih)** | 0.9345 | 0.8152 | 0.6222 | 0.7179 | 0.6667 | 0.9637 |
| Random Forest tuned | 0.9345 | 0.7962 | 0.5259 | 0.7802 | 0.6283 | 0.9641 |
| SVM tuned + augmentasi | 0.9337 | 0.8024 | 0.5630 | 0.7451 | 0.6414 | 0.9635 |
| Random Forest tuned + augmentasi | 0.9251 | 0.7397 | 0.3852 | 0.8000 | 0.5200 | 0.9594 |
