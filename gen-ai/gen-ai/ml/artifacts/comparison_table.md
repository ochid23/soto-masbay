| Model | Accuracy | F1 macro | Recall negatif | Precision negatif | F1 negatif | F1 positif |
|---|---|---|---|---|---|---|
| Baseline (kelas mayoritas) | 0.8947 | 0.4722 | 0.0000 | 0.0000 | 0.0000 | 0.9444 |
| SVM default | 0.9306 | 0.7702 | 0.4519 | 0.8026 | 0.5782 | 0.9622 |
| SVM class_weight=balanced | 0.9360 | 0.8221 | 0.6444 | 0.7190 | 0.6797 | 0.9645 |
| Random Forest default | 0.9158 | 0.6442 | 0.2000 | 1.0000 | 0.3333 | 0.9550 |
| Random Forest class_weight=balanced | 0.9134 | 0.6322 | 0.1852 | 0.9615 | 0.3106 | 0.9538 |
| SVM tuned **(terpilih)** | 0.9329 | 0.8184 | 0.6593 | 0.6899 | 0.6742 | 0.9626 |
| Random Forest tuned | 0.9360 | 0.7994 | 0.5259 | 0.7978 | 0.6339 | 0.9650 |
| SVM tuned + augmentasi | 0.9321 | 0.8065 | 0.6000 | 0.7105 | 0.6506 | 0.9624 |
| Random Forest tuned + augmentasi | 0.9197 | 0.7168 | 0.3481 | 0.7581 | 0.4772 | 0.9565 |
